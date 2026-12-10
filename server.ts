import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { ALL_DEFAULT_GRADES } from './src/data/mockDatabase.ts';
import {
  FailedLookupProtector,
  SlidingWindowRateLimiter,
  sanitizeText,
  validateStudentLookupInput,
} from './src/utils/security.ts';
import {
  buildStudentAttendanceOnServer,
  buildStudentPaymentOnServer,
  createPortalToken,
  fetchBoardsForGradeOnServer,
  getAvailableGradesOnServer,
  getPublicAnnouncementsOnServer,
  getPublicHonorRollOnServer,
  getPublicSchedulesOnServer,
  lookupStudentOnServer,
  verifyPortalToken,
} from './server/sheetsGateway.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Rate limiters & anti-enumeration shields
const generalApiLimiter = new SlidingWindowRateLimiter({
  maxRequests: 240,
  windowMs: 60 * 1000,
});
const lookupRequestLimiter = new SlidingWindowRateLimiter({
  maxRequests: 25,
  windowMs: 60 * 1000,
});
const failedLookupShield = new FailedLookupProtector({
  maxFailures: 8,
  windowMs: 5 * 60 * 1000,
  lockoutMs: 3 * 60 * 1000,
});

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return sanitizeText(forwarded.split(',')[0], 64) || 'unknown';
  }
  return sanitizeText(req.ip || req.socket.remoteAddress || 'unknown', 64) || 'unknown';
}

function buildSecurityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '').toLowerCase();
  if (proto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Content Security Policy tuned to preserve Vite dev, Google Fonts, GTM, Drive images & AI Studio iframe preview
  const devScriptSources = IS_PRODUCTION ? '' : ' https://cdn.jsdelivr.net';
  const cspDirectives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com${devScriptSources}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://lh3.googleusercontent.com https://drive.google.com https://*.googleusercontent.com https://i.postimg.cc https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com ws: wss:",
    "frame-src 'self' https://www.googletagmanager.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.run.app https://*.googleusercontent.com",
  ];
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));

  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }

  next();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(buildSecurityHeaders);

  // Strict bounded JSON parser for API endpoints
  app.use('/api', express.json({ limit: '16kb', strict: true }));

  // Malformed JSON error guard
  app.use('/api', (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'صيغة الطلب غير صالحة.' });
      return;
    }
    next(err);
  });

  // Global per-IP API rate limit
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const clientIp = extractClientIp(req);
    const decision = generalApiLimiter.check(`api:${clientIp}`);
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: `تم تجاوز الحد المسموح للطلبات مؤقتاً. يرجى المحاولة بعد ${decision.retryAfterSeconds} ثانية.`,
        retryAfterSeconds: decision.retryAfterSeconds,
      });
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/public/bootstrap', async (_req, res) => {
    try {
      const [grades, announcements, honorRoll, schedules] = await Promise.all([
        getAvailableGradesOnServer(ALL_DEFAULT_GRADES),
        getPublicAnnouncementsOnServer(),
        getPublicHonorRollOnServer(),
        getPublicSchedulesOnServer(),
      ]);
      res.json({ grades, announcements, honorRoll, schedules });
    } catch {
      res.status(503).json({ error: 'تعذر تحديث البيانات مؤقتاً، يرجى المحاولة بعد قليل.' });
    }
  });

  app.get('/api/public/announcements', async (_req, res) => {
    try {
      const announcements = await getPublicAnnouncementsOnServer();
      res.json({ announcements });
    } catch {
      res.status(503).json({ error: 'تعذر جلب الإعلانات مؤقتاً.' });
    }
  });

  app.get('/api/public/honor-roll', async (_req, res) => {
    try {
      const honorRoll = await getPublicHonorRollOnServer();
      res.json({ honorRoll });
    } catch {
      res.status(503).json({ error: 'تعذر جلب لوحة الشرف مؤقتاً.' });
    }
  });

  app.get('/api/public/schedules', async (_req, res) => {
    try {
      const schedules = await getPublicSchedulesOnServer();
      res.json({ schedules });
    } catch {
      res.status(503).json({ error: 'تعذر جلب جدول المواعيد مؤقتاً.' });
    }
  });

  // Protected Single-Student Lookup with Anti-Enumeration & Rate-Limit Lockout
  app.post('/api/student/lookup', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);

    const lookupGate = lookupRequestLimiter.check(`lookup:${clientIp}`);
    if (!lookupGate.allowed) {
      res.setHeader('Retry-After', String(lookupGate.retryAfterSeconds));
      res.status(429).json({
        error: `تم إرسال محاولات بحث كثيرة، يرجى الانتظار ${lookupGate.retryAfterSeconds} ثانية ثم المحاولة مجدداً.`,
        retryAfterSeconds: lookupGate.retryAfterSeconds,
      });
      return;
    }

    const lockDecision = failedLookupShield.checkBlocked(`fail:${clientIp}`);
    if (!lockDecision.allowed) {
      res.setHeader('Retry-After', String(lockDecision.retryAfterSeconds));
      res.status(429).json({
        error: `تم حظر البحث مؤقتاً لكثرة الأكواد غير الصحيحة. يرجى الانتظار ${lockDecision.retryAfterSeconds} ثانية.`,
        retryAfterSeconds: lockDecision.retryAfterSeconds,
      });
      return;
    }

    const validation = validateStudentLookupInput(req.body?.grade, req.body?.studentCode);
    if (!validation.ok) {
      res.status(400).json({ error: validation.errorAr || 'بيانات البحث غير صالحة.' });
      return;
    }

    try {
      const student = await lookupStudentOnServer(validation.grade, validation.studentCode);
      if (!student) {
        const failDecision = failedLookupShield.recordFailure(`fail:${clientIp}`);
        // Small timing jitter mitigates automated side-channel code guessing
        await sleep(80 + Math.floor(Math.random() * 80));

        if (!failDecision.allowed) {
          res.setHeader('Retry-After', String(failDecision.retryAfterSeconds));
          res.status(429).json({
            error: `تم إيقاف البحث مؤقتاً لكثرة المحاولات الخاطئة. يرجى الانتظار ${failDecision.retryAfterSeconds} ثانية.`,
            retryAfterSeconds: failDecision.retryAfterSeconds,
          });
          return;
        }

        res.json({ found: false, student: null });
        return;
      }

      failedLookupShield.recordSuccess(`fail:${clientIp}`);
      const portalToken = createPortalToken(student.grade, student.id);
      res.json({ found: true, student, portalToken });
    } catch {
      res.status(503).json({ error: 'حدث خطأ مؤقت أثناء جلب بيانات الطالب، يرجى المحاولة مرة أخرى.' });
    }
  });

  // Single-Student Real-Time Bundle (Grades + Attendance + Payment for ONLY verified student)
  app.post('/api/student/portal-data', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);
    const lockDecision = failedLookupShield.checkBlocked(`fail:${clientIp}`);
    if (!lockDecision.allowed) {
      res.setHeader('Retry-After', String(lockDecision.retryAfterSeconds));
      res.status(429).json({
        error: `يرجى الانتظار ${lockDecision.retryAfterSeconds} ثانية قبل إعادة المحاولة.`,
        retryAfterSeconds: lockDecision.retryAfterSeconds,
      });
      return;
    }

    const validation = validateStudentLookupInput(req.body?.grade, req.body?.studentCode);
    if (!validation.ok) {
      res.status(400).json({ error: validation.errorAr || 'بيانات غير صالحة.' });
      return;
    }

    const providedToken = typeof req.body?.portalToken === 'string' ? req.body.portalToken : '';
    const tokenOk = providedToken
      ? verifyPortalToken(providedToken, validation.grade, validation.studentCode)
      : true;
    if (!tokenOk) {
      res.status(401).json({ error: 'انتهت صلاحية جلسة التحقق، يرجى إدخال كود الطالب مجدداً.' });
      return;
    }

    try {
      const student = await lookupStudentOnServer(validation.grade, validation.studentCode);
      if (!student) {
        failedLookupShield.recordFailure(`fail:${clientIp}`);
        res.status(404).json({ error: 'لم يتم العثور على بيانات الطالب.' });
        return;
      }

      const [attendance, payment] = await Promise.all([
        buildStudentAttendanceOnServer(student),
        buildStudentPaymentOnServer(student.grade, student.id),
      ]);

      res.json({ student, attendance, payment });
    } catch {
      res.status(503).json({ error: 'تعذر تحديث بيانات الطالب حالياً.' });
    }
  });

  // Grade-Locked Classroom Boards Endpoint (requires verified student in that grade)
  app.post('/api/boards', async (req: Request, res: Response) => {
    const clientIp = extractClientIp(req);
    const lockDecision = failedLookupShield.checkBlocked(`fail:${clientIp}`);
    if (!lockDecision.allowed) {
      res.setHeader('Retry-After', String(lockDecision.retryAfterSeconds));
      res.status(429).json({
        error: `يرجى الانتظار ${lockDecision.retryAfterSeconds} ثانية قبل إعادة المحاولة.`,
        retryAfterSeconds: lockDecision.retryAfterSeconds,
      });
      return;
    }

    const validation = validateStudentLookupInput(req.body?.grade, req.body?.studentCode);
    if (!validation.ok) {
      res.status(403).json({ error: 'يرجى التحقق من كود الطالب أولاً لفتح سبورة الحصص.' });
      return;
    }

    const providedToken = typeof req.body?.portalToken === 'string' ? req.body.portalToken : '';
    if (providedToken && !verifyPortalToken(providedToken, validation.grade, validation.studentCode)) {
      res.status(401).json({ error: 'جلسة التحقق غير صالحة، يرجى تسجيل كود الطالب من جديد.' });
      return;
    }

    try {
      const verifiedStudent = await lookupStudentOnServer(validation.grade, validation.studentCode);
      if (!verifiedStudent) {
        failedLookupShield.recordFailure(`fail:${clientIp}`);
        res.status(403).json({ error: 'كود الطالب غير مسجل في هذا الصف.' });
        return;
      }

      const items = await fetchBoardsForGradeOnServer(verifiedStudent.grade);
      res.json({ grade: verifiedStudent.grade, items });
    } catch {
      res.status(503).json({ error: 'تعذر جلب سبورة الحصص مؤقتاً.' });
    }
  });

  // Return clean 404 for unknown /api routes (no HTML leak)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'المسار غير موجود.' });
  });

  // Safe error boundary for Express API routes (never expose stack traces)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      console.error('[API Error]', err instanceof Error ? err.message : 'Unknown error');
      if (!res.headersSent) {
        res.status(500).json({ error: 'حدث خطأ داخلي في الخادم.' });
      }
      return;
    }
    next(err);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        index: 'index.html',
      })
    );
    app.use((_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (${IS_PRODUCTION ? 'production' : 'development'})`);
    // Background non-blocking cache warm-up so first visitors get instant responses
    Promise.allSettled([
      getAvailableGradesOnServer(ALL_DEFAULT_GRADES),
      getPublicAnnouncementsOnServer(),
      getPublicHonorRollOnServer(),
      getPublicSchedulesOnServer(),
    ]).catch(() => {});
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
