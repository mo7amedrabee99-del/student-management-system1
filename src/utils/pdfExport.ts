import { jsPDF } from 'jspdf';
import type { StudentRecord } from '../data/mockDatabase.ts';
import type { StudentPerformanceSummary } from './grading.ts';
import { TEACHER_PHONE_LOCAL } from './grading.ts';
import type { MonthlyAttendanceRecord, StudentAttendanceData } from './attendance.ts';
import { formatArabicSessionCount } from './attendance.ts';

export interface PdfPageGeometry {
  pageWidthMm: number;
  pageHeightMm: number;
  drawXMm: number;
  drawYMm: number;
  drawWidthMm: number;
  drawHeightMm: number;
}

/**
 * يحسب أبعاد صفحة PDF (مقاس A4 بالملليمتر أو ارتفاع متناسب للصفحات الطويلة)
 * لضمان عدم قص المحتوى أو تقسيم الشهادة بين صفحتين مع الحفاظ على تناسق العرض والطباعة.
 */
export function computePdfPageGeometry(
  logicalWidth: number,
  logicalHeight: number
): PdfPageGeometry {
  const a4Width = 210;
  const a4Height = 297;
  const margin = 5;
  const safeW = Math.max(1, logicalWidth);
  const safeH = Math.max(1, logicalHeight);

  const maxInnerW = a4Width - margin * 2;
  const maxInnerH = a4Height - margin * 2;
  const aspectRatio = safeH / safeW;
  const naturalHeightAtA4Width = maxInnerW * aspectRatio;

  if (naturalHeightAtA4Width <= maxInnerH) {
    // يلائم ورقة A4 قياسية بالكامل — توسيط أنيق داخل الصفحة
    const drawHeightMm = Number(naturalHeightAtA4Width.toFixed(2));
    const drawYMm = Number(((a4Height - drawHeightMm) / 2).toFixed(2));
    return {
      pageWidthMm: a4Width,
      pageHeightMm: a4Height,
      drawXMm: margin,
      drawYMm,
      drawWidthMm: maxInnerW,
      drawHeightMm,
    };
  }

  // محتوى أطول (مثلاً شهادة بها تقييمات كثيرة) -> توسيع ارتفاع الصفحة الواحدة بسلاسة بدون قص
  const fittedPageHeight = Math.ceil(naturalHeightAtA4Width + margin * 2);
  return {
    pageWidthMm: a4Width,
    pageHeightMm: fittedPageHeight,
    drawXMm: margin,
    drawYMm: margin,
    drawWidthMm: maxInnerW,
    drawHeightMm: Number(naturalHeightAtA4Width.toFixed(2)),
  };
}

/**
 * تنظيف اسم ملف الـ PDF مع الحفاظ على الحروف العربية والأرقام.
 */
export function sanitizePdfFileName(baseName: string, extension: 'pdf' | 'png' = 'pdf'): string {
  const cleaned = String(baseName || 'document')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
  const safeBase = cleaned || 'student-report';
  return safeBase.endsWith(`.${extension}`) ? safeBase : `${safeBase}.${extension}`;
}

/**
 * تقسيم النص الطويل على أسطر متعددة حسب العرض الفعلي بالبكسل على Canvas
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const normalized = String(text || '').trim().replace(/\s+/g, ' ');
  if (!normalized) return [];
  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) {
          lines[lines.length - 1] = `${lines[lines.length - 1].slice(0, -3)}...`;
          return lines;
        }
        current = word;
      } else {
        // كلمة أطول من السطر نفسه -> قص آمن
        let chunk = word;
        while (chunk.length > 4 && ctx.measureText(`${chunk}...`).width > maxWidth) {
          chunk = chunk.slice(0, -1);
        }
        lines.push(`${chunk}...`);
        if (lines.length >= maxLines) return lines;
        current = '';
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function wrapMultiParagraphCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const paragraphs = String(text || '')
    .split(/\n+|\.\s*(?=(?:السبت|الأحد|الاحد|الإثنين|الاثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه|\d{1,2}[/-]\d{1,2}))/)
    .map((p) => p.trim())
    .filter(Boolean);

  const allLines: string[] = [];
  for (const para of paragraphs) {
    const remaining = maxLines - allLines.length;
    if (remaining <= 0) break;
    const wrapped = wrapCanvasText(ctx, para, maxWidth, remaining);
    allLines.push(...wrapped);
  }
  return allLines.slice(0, maxLines);
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alignTop = false
) {
  const imgRatio = img.width / img.height;
  const targetRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = alignTop ? 0 : (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawDocumentBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor = '#22D3EE'
) {
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#071124');
  bgGrad.addColorStop(0.5, '#0b1930');
  bgGrad.addColorStop(1, '#060d1b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const topGlow = ctx.createRadialGradient(width / 2, 110, 30, width / 2, 110, 620);
  topGlow.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
  topGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  // الإطار الخارجي المزدوج الفخم
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(24, 24, width - 48, height - 48, 30);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(52, 211, 153, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(34, 34, width - 68, height - 68, 24);
  ctx.stroke();
  ctx.restore();

  // شريط علوي مضيء متدرج
  const topBarGrad = ctx.createLinearGradient(56, 0, width - 56, 0);
  topBarGrad.addColorStop(0, '#10B981');
  topBarGrad.addColorStop(0.5, accentColor);
  topBarGrad.addColorStop(1, '#0EA5E9');
  ctx.save();
  ctx.fillStyle = topBarGrad;
  ctx.beginPath();
  ctx.roundRect(54, 48, width - 108, 5, 3);
  ctx.fill();
  ctx.restore();
}

export interface CertificateRenderParams {
  student: StudentRecord;
  summary: StudentPerformanceSummary;
  teacherAvatarUrl: string;
  issueDateFormatted: string;
  hideStudentCode?: boolean;
  honorRank?: number | null;
}

/**
 * إنشاء Canvas فائق الدقة (2x Retina = 2480px) لشهادة النتيجة والدرجات
 */
export async function renderCertificateCanvas({
  student,
  summary,
  teacherAvatarUrl,
  issueDateFormatted,
  hideStudentCode = false,
  honorRank = null,
}: CertificateRenderParams): Promise<{ canvas: HTMLCanvasElement; logicalWidth: number; logicalHeight: number }> {
  await document.fonts.ready;
  const teacherImg = await loadImageElement(teacherAvatarUrl);

  const logicalWidth = 1240;
  const scale = 2;

  // حساب مسبق لأسطر الملاحظة لتحديد الارتفاع بدقة دون قص
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  let noteLines: string[] = [];
  if (mCtx && student.note) {
    mCtx.font = '700 19px Cairo, sans-serif';
    noteLines = wrapMultiParagraphCanvasText(mCtx, `«${student.note}»`, logicalWidth - 170, 6);
  }

  const rowCount = Math.max(1, Math.ceil(summary.parsedCards.length / 2));
  const cardsSectionHeight = rowCount * 120;
  const noteBoxHeight = student.note ? Math.max(106, 62 + noteLines.length * 30) : 0;
  const logicalHeight = 590 + cardsSectionHeight + (noteBoxHeight ? noteBoxHeight + 24 : 0) + 92;

  const canvas = document.createElement('canvas');
  canvas.width = logicalWidth * scale;
  canvas.height = logicalHeight * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }
  ctx.scale(scale, scale);

  drawDocumentBackdrop(ctx, logicalWidth, logicalHeight, '#22D3EE');

  // 1. الهيدر العلوي للشهادة
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, 68, logicalWidth - 108, 174, 22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const avatarSize = 132;
  const avatarX = logicalWidth - 54 - 22 - avatarSize;
  const avatarY = 89;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 20);
  ctx.closePath();
  ctx.clip();
  if (teacherImg) {
    drawImageCover(ctx, teacherImg, avatarX, avatarY, avatarSize, avatarSize, true);
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 20);
  ctx.stroke();
  ctx.restore();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  ctx.fillStyle = '#34D399';
  ctx.font = '800 18px Cairo, sans-serif';
  ctx.fillText('منصة المتفوقين في الرياضيات — شهادة تقييم مستوى الطالب', avatarX - 24, 118);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px Cairo, sans-serif';
  ctx.fillText('مستر محمد الجزار', avatarX - 24, 168);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px Cairo, sans-serif';
  ctx.fillText(
    'خبير تدريس مادة الرياضيات للمراحل الابتدائية والإعدادية والثانوية',
    avatarX - 24,
    208
  );

  // ختم الاعتماد يسار الهيدر
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(80, 96, 224, 118, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '900 18px Cairo, sans-serif';
  ctx.fillText('✓ شهادة معتمدة وموثقة', 192, 134);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 14px Cairo, sans-serif';
  ctx.fillText(`تاريخ الإصدار: ${issueDateFormatted}`, 192, 165);

  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 16px Cairo, sans-serif';
  ctx.fillText(`هاتف: ${TEACHER_PHONE_LOCAL}`, 192, 194);
  ctx.restore();

  // 2. صندوق بيانات الطالب + دائرة النسبة المئوية
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, 262, logicalWidth - 108, 186, 22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 17px Cairo, sans-serif';
  ctx.fillText('تُمنح هذه الشهادة للطالب / الطالبة:', logicalWidth - 84, 302);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 35px Cairo, sans-serif';
  const nameLine = wrapCanvasText(ctx, student.name, logicalWidth - 640, 1)[0] || student.name;
  ctx.fillText(nameLine, logicalWidth - 84, 352);

  const metaParts = [
    `الصف ${student.grade}`,
    honorRank ? `المركز #${honorRank} في لوحة الشرف` : '',
    !hideStudentCode && student.id ? `كود الطالب: #${student.id}` : '',
    student.group ? student.group : '',
  ].filter(Boolean);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '800 18px Cairo, sans-serif';
  const metaLines = wrapCanvasText(ctx, metaParts.join('   •   '), logicalWidth - 640, 2);
  metaLines.forEach((line, i) => {
    ctx.fillText(line, logicalWidth - 84, 392 + i * 26);
  });

  // صندوق التقدير والدائرة يسار البطاقة (بعرض موسع يمنع التداخل مع الدائرة)
  const gaugeStrokeColor =
    summary.badge.tier === 'legendary'
      ? '#34D399'
      : summary.badge.tier === 'distinguished'
        ? '#06B6D4'
        : summary.badge.tier === 'rising'
          ? '#38BDF8'
          : '#F43F5E';

  ctx.save();
  ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(76, 280, 440, 150, 18);
  ctx.fill();
  ctx.stroke();

  // رسم الدائرة (Donut Ring)
  const cx = 138;
  const cy = 355;
  const r = 42;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 8.5;
  ctx.stroke();

  const pctFraction = Math.max(0, Math.min(100, summary.overallPercentage)) / 100;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pctFraction);
  ctx.strokeStyle = gaugeStrokeColor;
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 21px Cairo, sans-serif';
  ctx.fillText(`${summary.overallPercentage}%`, cx, cy + 5);
  ctx.fillStyle = '#67E8F9';
  ctx.font = '700 11px Cairo, sans-serif';
  ctx.fillText('النسبة الكلية', cx, cy + 23);

  // النصوص يمين الدائرة داخل صندوق التقدير مع التفاف ذكي يمنع لمس الدائرة
  const gaugeTextRightX = 496;
  const gaugeTextMaxW = 290; // 496 - 206 (مسافة أمان 22px عن حافة الدائرة 184)
  ctx.textAlign = 'right';

  ctx.font = '900 18px Cairo, sans-serif';
  const fitsSingleLine18 = ctx.measureText(summary.badge.title).width <= gaugeTextMaxW;
  const badgeFont = fitsSingleLine18 ? '900 18px Cairo, sans-serif' : '800 16px Cairo, sans-serif';
  ctx.font = badgeFont;
  const badgeTitleLines = fitsSingleLine18
    ? [summary.badge.title]
    : wrapCanvasText(ctx, summary.badge.title, gaugeTextMaxW, 2);

  const isTwoLines = badgeTitleLines.length > 1;
  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 15px Cairo, sans-serif';
  ctx.fillText(`التقدير العام: ${summary.badge.gradeLabel}`, gaugeTextRightX, isTwoLines ? 313 : 322);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = badgeFont;
  badgeTitleLines.forEach((line, idx) => {
    ctx.fillText(line, gaugeTextRightX, (isTwoLines ? 342 : 356) + idx * 23);
  });

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '800 15px Cairo, sans-serif';
  ctx.fillText(
    summary.totalMax > 0
      ? `المجموع الكلي: ${summary.totalEarned} / ${summary.totalMax}`
      : `التقييمات المرصودة: ${summary.parsedCards.length} تقييم`,
    gaugeTextRightX,
    isTwoLines ? 419 : 412
  );
  ctx.restore();

  // 3. قسم بيان الدرجات
  ctx.textAlign = 'right';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '900 21px Cairo, sans-serif';
  ctx.fillText('بيان درجات الاختبارات والتقييمات المسجلة:', logicalWidth - 58, 492);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 16px Cairo, sans-serif';
  ctx.fillText(`عدد التقييمات: ${summary.parsedCards.length}`, 58, 492);

  const isSingleCard = summary.parsedCards.length === 1;
  const cardWidth = isSingleCard ? logicalWidth - 108 : (logicalWidth - 132) / 2;
  const cardHeight = 104;

  summary.parsedCards.forEach((card, index) => {
    const col = isSingleCard ? 0 : index % 2;
    const row = isSingleCard ? 0 : Math.floor(index / 2);
    const x = col === 0 ? logicalWidth - 54 - cardWidth : 54;
    const y = 514 + row * 120;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardWidth, cardHeight, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px Cairo, sans-serif';
    const titleLines = wrapCanvasText(
      ctx,
      card.cleanTitle,
      card.isTextValue ? cardWidth - 44 : cardWidth - 175,
      1
    );
    ctx.fillText(titleLines[0] || card.cleanTitle, x + cardWidth - 20, y + 34);

    if (card.isTextValue) {
      ctx.fillStyle = '#67E8F9';
      ctx.font = '800 14px Cairo, sans-serif';
      const valLines = wrapCanvasText(ctx, card.rawValue, cardWidth - 44, 2);
      valLines.forEach((vl, li) => {
        ctx.fillText(vl, x + cardWidth - 20, y + 62 + li * 20);
      });
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 14px Cairo, sans-serif';
      ctx.fillText(`المستوى: ${card.levelLabel}`, x + cardWidth - 20, y + 64);

      ctx.textAlign = 'left';
      const scoreColor = card.isPending
        ? '#94A3B8'
        : card.level === 'excellent'
          ? '#34D399'
          : card.level === 'good'
            ? '#38BDF8'
            : '#FB7185';
      ctx.fillStyle = scoreColor;
      ctx.font = card.isPending ? '800 17px Cairo, sans-serif' : '900 22px Cairo, sans-serif';
      ctx.fillText(card.rawValue, x + 20, y + 38);

      if (!card.isAttendanceOrPercentageOnly && !card.isPending) {
        ctx.fillStyle = '#67E8F9';
        ctx.font = '800 14px Cairo, sans-serif';
        ctx.fillText(`${card.percentage}%`, x + 20, y + 64);
      }

      // شريط التقدم المصغر
      const barX = x + 20;
      const barY = y + 84;
      const barW = cardWidth - 40;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 6, 3);
      ctx.fill();

      const fillPct = card.isPending ? 0 : Math.max(0, Math.min(100, card.percentage)) / 100;
      if (fillPct > 0) {
        ctx.fillStyle = scoreColor;
        ctx.beginPath();
        ctx.roundRect(barX, barY, Math.max(8, barW * fillPct), 6, 3);
        ctx.fill();
      }
    }
    ctx.restore();
  });

  // 4. صندوق ملاحظات المعلم (مع التفاف متعدد الأسطر)
  const cardsBottomY = 514 + cardsSectionHeight;
  if (student.note) {
    const ny = cardsBottomY + 8;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.30)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(54, ny, logicalWidth - 108, noteBoxHeight, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#67E8F9';
    ctx.font = '900 17px Cairo, sans-serif';
    ctx.fillText('ملاحظات مسجلة:', logicalWidth - 80, ny + 34);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 19px Cairo, sans-serif';
    noteLines.forEach((line, i) => {
      ctx.fillText(line, logicalWidth - 80, ny + 68 + i * 29);
    });
    ctx.restore();
  }

  // 5. التذييل الرسمي
  const footerLineY = logicalHeight - 78;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(54, footerLineY);
  ctx.lineTo(logicalWidth - 54, footerLineY);
  ctx.stroke();

  const footerTextY = logicalHeight - 48;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 16px Cairo, sans-serif';
  ctx.fillText(
    'شهادة مستخرجة ومعتمدة من منصة مستر محمد الجزار للرياضيات',
    logicalWidth - 56,
    footerTextY
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 16px Cairo, sans-serif';
  ctx.fillText(`إشراف: مستر محمد الجزار   |   ${TEACHER_PHONE_LOCAL}`, 56, footerTextY);
  ctx.restore();

  return { canvas, logicalWidth, logicalHeight };
}

export interface AttendanceRenderParams {
  student: StudentRecord;
  attendanceData: StudentAttendanceData;
  monthRecord: MonthlyAttendanceRecord;
  teacherAvatarUrl: string;
  issueDateFormatted: string;
  hideStudentCode?: boolean;
}

/**
 * إنشاء Canvas فائق الدقة (2x Retina = 2480px) لبيان الحضور والغياب الشهري
 * متضمناً المسار الزمني المتصل للحصص وبطاقات التفاصيل وتنبيه الغياب.
 */
export async function renderAttendanceCanvas({
  student,
  attendanceData,
  monthRecord,
  teacherAvatarUrl,
  issueDateFormatted,
  hideStudentCode = false,
}: AttendanceRenderParams): Promise<{ canvas: HTMLCanvasElement; logicalWidth: number; logicalHeight: number }> {
  await document.fonts.ready;
  const teacherImg = await loadImageElement(teacherAvatarUrl);

  const logicalWidth = 1240;
  const scale = 2;

  const missedSessions = monthRecord.sessions.filter((s) => s.status === 'absent');
  const hasAbsences = missedSessions.length > 0;
  const hasAnyDetailNotes = monthRecord.sessions.some((s) => Boolean(s.detailNote));
  const timelineWrapRows = monthRecord.sessions.length > 12 ? 2 : 1;
  const railBoxHeight = timelineWrapRows > 1 ? 228 : 122;
  const timelineSectionHeight = 36 + railBoxHeight;

  const sessionRows = Math.max(1, Math.ceil(monthRecord.sessions.length / 4));
  const boxH = hasAnyDetailNotes ? 126 : 114;
  const rowGap = 16;
  const sessionsGridHeight = sessionRows * boxH + (sessionRows - 1) * rowGap;

  // ارتفاع ديناميكي يشمل الهيدر + 4 KPI + الشريط التراكمي + المسار الزمني + تنبيه الغياب + شبكة الحصص + التذييل
  const logicalHeight =
    66 + // top padding
    158 + // header
    20 +
    108 + // 4-col stats
    14 +
    46 + // term cumulative bar
    22 +
    timelineSectionHeight + // connected timeline bar
    (hasAbsences ? 64 : 0) +
    28 +
    40 + // grid header
    sessionsGridHeight +
    88; // footer

  const canvas = document.createElement('canvas');
  canvas.width = logicalWidth * scale;
  canvas.height = logicalHeight * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }
  ctx.scale(scale, scale);

  drawDocumentBackdrop(ctx, logicalWidth, logicalHeight, '#10B981');

  // 1. الهيدر العلوي لبيان الحضور
  let cursorY = 66;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, cursorY, logicalWidth - 108, 158, 22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const avatarSize = 118;
  const avatarX = logicalWidth - 54 - 22 - avatarSize;
  const avatarY = cursorY + 20;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 18);
  ctx.closePath();
  ctx.clip();
  if (teacherImg) {
    drawImageCover(ctx, teacherImg, avatarX, avatarY, avatarSize, avatarSize, true);
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 18);
  ctx.stroke();
  ctx.restore();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 17px Cairo, sans-serif';
  ctx.fillText(
    'منصة مستر محمد الجزار — بيان متابعة الحضور والغياب الشهري',
    avatarX - 22,
    cursorY + 46
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 32px Cairo, sans-serif';
  const attendanceTitle =
    wrapCanvasText(ctx, `${student.name} — الصف ${student.grade}`, avatarX - 355, 1)[0] ||
    `${student.name} — الصف ${student.grade}`;
  ctx.fillText(attendanceTitle, avatarX - 22, cursorY + 92);

  const metaItems = [
    monthRecord.monthDisplayTitle,
    attendanceData.scheduleDaysLabel ? `أيام الحصص: ${attendanceData.scheduleDaysLabel}` : '',
    !hideStudentCode && student.id ? `كود الطالب: #${student.id}` : '',
  ].filter(Boolean);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 17px Cairo, sans-serif';
  const metaHeaderLine =
    wrapCanvasText(ctx, metaItems.join('   ·   '), avatarX - 355, 1)[0] ||
    metaItems.join('   ·   ');
  ctx.fillText(metaHeaderLine, avatarX - 22, cursorY + 128);

  // شارة الالتزام وتاريخ البيان على اليسار
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.40)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(78, cursorY + 26, 238, 106, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.font = '900 17px Cairo, sans-serif';
  ctx.fillText(monthRecord.commitmentBadge, 197, cursorY + 62);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 14px Cairo, sans-serif';
  ctx.fillText(`تاريخ البيان: ${issueDateFormatted}`, 197, cursorY + 92);

  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 14px Cairo, sans-serif';
  ctx.fillText(`سلسلة الحضور: ${attendanceData.consecutivePresentStreak} حصص`, 197, cursorY + 118);
  ctx.restore();

  // 2. شريط الإحصائيات الـ 4 الموحّد
  cursorY += 158 + 20;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, cursorY, logicalWidth - 108, 108, 18);
  ctx.fill();
  ctx.stroke();

  const innerW = logicalWidth - 108;
  const colW = innerW / 4;

  // فواصل عمودية دقيقة
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const lx = 54 + colW * i;
    ctx.beginPath();
    ctx.moveTo(lx, cursorY + 18);
    ctx.lineTo(lx, cursorY + 90);
    ctx.stroke();
  }

  const statCells = [
    {
      label: 'الشهر الدراسي',
      val: monthRecord.monthDisplayTitle,
      color: '#67E8F9',
    },
    {
      label: 'مرات الحضور',
      val: formatArabicSessionCount(monthRecord.presentCount),
      color: '#34D399',
    },
    {
      label: 'مرات الغياب',
      val: formatArabicSessionCount(monthRecord.absentCount),
      color: monthRecord.absentCount > 0 ? '#FB7185' : '#CBD5E1',
    },
    {
      label: 'نسبة حضور الشهر',
      val: monthRecord.recordedCount > 0 ? `${monthRecord.attendancePercentage}%` : '—',
      color: '#FFFFFF',
    },
  ];

  ctx.textAlign = 'center';
  statCells.forEach((cell, i) => {
    const cx = logicalWidth - 54 - colW * i - colW / 2;
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px Cairo, sans-serif';
    ctx.fillText(cell.label, cx, cursorY + 36);

    ctx.fillStyle = cell.color;
    ctx.font = '900 22px Cairo, sans-serif';
    ctx.fillText(cell.val, cx, cursorY + 72);

    if (i === 3 && monthRecord.recordedCount > 0) {
      const barW = 120;
      const bx = cx - barW / 2;
      const by = cursorY + 86;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, 5, 3);
      ctx.fill();

      const fillColor =
        monthRecord.attendancePercentage >= 85
          ? '#34D399'
          : monthRecord.attendancePercentage >= 65
            ? '#FBBF24'
            : '#FB7185';
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.roundRect(
        bx,
        by,
        Math.max(6, (barW * monthRecord.attendancePercentage) / 100),
        5,
        3
      );
      ctx.fill();
    }
  });
  ctx.restore();

  // 3. شريط المؤشرات التراكمي للترم
  cursorY += 108 + 14;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(54, cursorY, logicalWidth - 108, 46, 14);
  ctx.fill();
  ctx.stroke();

  const termLabels = [
    `إجمالي الحضور التراكمي: ${attendanceData.totalRecordedPresent} / ${attendanceData.totalRecordedSessions} حصة`,
    `إجمالي الغياب: ${formatArabicSessionCount(attendanceData.totalRecordedAbsent)}`,
    `نسبة الالتزام العامة: ${attendanceData.overallTermAttendancePercentage}%`,
  ];
  ctx.textAlign = 'center';
  const tCol = innerW / 3;
  termLabels.forEach((lbl, idx) => {
    const cx = logicalWidth - 54 - tCol * idx - tCol / 2;
    ctx.fillStyle = idx === 0 ? '#67E8F9' : idx === 2 ? '#6EE7B7' : '#CBD5E1';
    ctx.font = '800 15px Cairo, sans-serif';
    ctx.fillText(lbl, cx, cursorY + 29);
  });
  ctx.restore();

  // 4. المسار الزمني المتصل لحصص الشهر
  cursorY += 46 + 22;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 19px Cairo, sans-serif';
  ctx.fillText(`المسار الزمني لحصص ${monthRecord.monthNameAr}:`, logicalWidth - 58, cursorY + 18);

  const scheduledTotal = Math.max(
    0,
    monthRecord.sessions.length - (monthRecord.cancelledCount || 0)
  );
  ctx.textAlign = 'left';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 15px Cairo, sans-serif';
  ctx.fillText(
    `مكتمل ${monthRecord.recordedCount} من ${scheduledTotal} حصص`,
    58,
    cursorY + 18
  );

  const railBoxY = cursorY + 32;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(54, railBoxY, logicalWidth - 108, railBoxHeight, 18);
  ctx.fill();
  ctx.stroke();

  const totalSessionsCount = Math.max(1, monthRecord.sessions.length);
  const railPadding = totalSessionsCount > 8 ? 64 : 85;
  const railSpan = logicalWidth - 108 - railPadding * 2;
  const maxPerRailRow = timelineWrapRows > 1 ? Math.ceil(totalSessionsCount / 2) : totalSessionsCount;

  for (let rowIdx = 0; rowIdx < timelineWrapRows; rowIdx++) {
    const rowSlice = monthRecord.sessions.slice(
      rowIdx * maxPerRailRow,
      (rowIdx + 1) * maxPerRailRow
    );
    const count = Math.max(1, rowSlice.length);
    const nodeY = railBoxY + 42 + rowIdx * 106;
    const resolvedInRow = rowSlice.filter((s) => s.status !== 'upcoming').length;

    if (count > 1) {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(54 + railPadding, nodeY);
      ctx.lineTo(logicalWidth - 54 - railPadding, nodeY);
      ctx.stroke();

      if (resolvedInRow > 0) {
        const doneSteps = Math.min(count - 1, resolvedInRow - 0.5);
        const startX = logicalWidth - 54 - railPadding;
        const endX = startX - (railSpan * Math.max(0, doneSteps)) / (count - 1);
        const railGrad = ctx.createLinearGradient(startX, nodeY, endX, nodeY);
        railGrad.addColorStop(0, '#34D399');
        railGrad.addColorStop(1, '#22D3EE');
        ctx.strokeStyle = railGrad;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(startX, nodeY);
        ctx.lineTo(endX, nodeY);
        ctx.stroke();
      }
    }

    rowSlice.forEach((sess, idx) => {
      const nx =
        count === 1
          ? logicalWidth / 2
          : logicalWidth - 54 - railPadding - (railSpan * idx) / (count - 1);

      const ringBg =
        sess.status === 'present'
          ? '#064E3B'
          : sess.status === 'absent'
            ? '#881337'
            : sess.status === 'late'
              ? '#78350F'
              : sess.status === 'excused'
                ? '#164E63'
                : sess.status === 'cancelled'
                  ? '#1E293B'
                  : '#0F172A';
      const ringStroke =
        sess.status === 'present'
          ? '#34D399'
          : sess.status === 'absent'
            ? '#FB7185'
            : sess.status === 'late'
              ? '#FBBF24'
              : sess.status === 'excused'
                ? '#22D3EE'
                : sess.status === 'cancelled'
                  ? '#94A3B8'
                  : 'rgba(255,255,255,0.22)';

      ctx.fillStyle = ringBg;
      ctx.strokeStyle = ringStroke;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(nx - 19, nodeY - 19, 38, 38, 11);
      ctx.fill();
      ctx.stroke();

      if (sess.isExtra) {
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.arc(nx + 16, nodeY - 16, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = ringStroke;
      ctx.font = '900 17px Cairo, sans-serif';
      const symbol =
        sess.status === 'present'
          ? '✓'
          : sess.status === 'absent'
            ? '✕'
            : sess.status === 'late'
              ? '!'
              : sess.status === 'excused'
                ? '✓'
                : sess.status === 'cancelled'
                  ? '—'
                  : String(sess.sessionIndex);
      ctx.fillText(symbol, nx, nodeY + 6);

      ctx.fillStyle =
        sess.isExtra
          ? '#67E8F9'
          : sess.status === 'upcoming' || sess.status === 'cancelled'
            ? '#94A3B8'
            : '#FFFFFF';
      ctx.font = '800 13px Cairo, sans-serif';
      ctx.fillText(sess.shortDate, nx, nodeY + 38);

      ctx.fillStyle = sess.isExtra ? '#22D3EE' : '#94A3B8';
      ctx.font = '700 12px Cairo, sans-serif';
      ctx.fillText(sess.isExtra ? `${sess.dayNameAr} ★` : sess.dayNameAr, nx, nodeY + 56);
    });
  }
  ctx.restore();

  // 5. شريط تنبيه الغياب (إن وجد)
  cursorY = railBoxY + railBoxHeight + 16;
  if (hasAbsences) {
    ctx.save();
    ctx.fillStyle = 'rgba(136, 19, 55, 0.35)';
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.50)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(54, cursorY, logicalWidth - 108, 48, 14);
    ctx.fill();
    ctx.stroke();

    const missedStr = missedSessions.map((s) => `${s.dayNameAr} ${s.shortDate}`).join('  ·  ');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FECDD3';
    ctx.font = '800 16px Cairo, sans-serif';
    const alertLine = wrapCanvasText(
      ctx,
      `أيام الغياب المسجلة: ${missedStr}`,
      logicalWidth - 160,
      1
    )[0];
    ctx.fillText(alertLine || '', logicalWidth - 76, cursorY + 30);
    ctx.restore();
    cursorY += 48 + 16;
  } else {
    cursorY += 12;
  }

  // 6. شبكة بطاقات الحصص التفصيلية (4 في الصف)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '900 19px Cairo, sans-serif';
  ctx.fillText(
    `تفاصيل حصص ${monthRecord.monthDisplayTitle} باليوم والتاريخ:`,
    logicalWidth - 58,
    cursorY + 22
  );

  const gridTopY = cursorY + 40;
  const colGap = 16;
  const boxW = (logicalWidth - 108 - colGap * 3) / 4;

  monthRecord.sessions.forEach((sess, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = logicalWidth - 54 - boxW - col * (boxW + colGap);
    const y = gridTopY + row * (boxH + rowGap);

    const isPresent = sess.status === 'present';
    const isAbsent = sess.status === 'absent';
    const isLate = sess.status === 'late';
    const isExcused = sess.status === 'excused';
    const isCancelled = sess.status === 'cancelled';

    const bg = isPresent
      ? 'rgba(6, 78, 59, 0.28)'
      : isAbsent
        ? 'rgba(136, 19, 55, 0.34)'
        : isLate
          ? 'rgba(120, 53, 15, 0.30)'
          : isExcused
            ? 'rgba(22, 78, 99, 0.30)'
            : isCancelled
              ? 'rgba(30, 41, 59, 0.60)'
              : 'rgba(15, 23, 42, 0.72)';

    const border = sess.isExtra && isPresent
      ? 'rgba(34, 211, 238, 0.55)'
      : isPresent
        ? 'rgba(52, 211, 153, 0.42)'
        : isAbsent
          ? 'rgba(251, 113, 133, 0.55)'
          : isLate
            ? 'rgba(251, 191, 36, 0.45)'
            : isExcused
              ? 'rgba(34, 211, 238, 0.45)'
              : isCancelled
                ? 'rgba(148, 163, 184, 0.40)'
                : 'rgba(255, 255, 255, 0.14)';

    const accent = isPresent
      ? '#34D399'
      : isAbsent
        ? '#FB7185'
        : isLate
          ? '#FBBF24'
          : isExcused
            ? '#22D3EE'
            : isCancelled
              ? '#94A3B8'
              : '#64748B';

    const defaultSubCaption = isPresent
      ? 'تم تسجيل الحضور'
      : isAbsent
        ? 'تم تسجيل الغياب'
        : isLate
          ? 'حضر متأخراً'
          : isExcused
            ? 'غياب بعذر مقبول'
            : isCancelled
              ? 'تم إلغاء الحصة'
              : sess.statusLabelAr === 'غير مسجل بعد'
                ? 'لم يُسجَّل في الشيت بعد'
                : 'موعد الحصة القادمة';

    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    // عنوان الحصة + حالة الحضور
    ctx.textAlign = 'right';
    ctx.fillStyle = sess.isExtra ? '#67E8F9' : '#94A3B8';
    ctx.font = sess.isExtra ? '800 13px Cairo, sans-serif' : '700 14px Cairo, sans-serif';
    const titleLabel =
      wrapCanvasText(ctx, sess.sessionTitle, boxW - 110, 1)[0] || sess.sessionTitle;
    ctx.fillText(titleLabel, x + boxW - 16, y + 29);

    ctx.textAlign = 'left';
    ctx.fillStyle = accent;
    ctx.font = '900 14px Cairo, sans-serif';
    ctx.fillText(sess.statusLabelAr, x + 16, y + 29);

    // اليوم والتاريخ
    ctx.textAlign = 'right';
    ctx.fillStyle = isCancelled ? '#CBD5E1' : '#FFFFFF';
    ctx.font = '900 18px Cairo, sans-serif';
    ctx.fillText(`${sess.dayNameAr} · ${sess.shortDate}`, x + boxW - 16, y + 66);

    if (sess.detailNote) {
      ctx.fillStyle = '#A5F3FC';
      ctx.font = '800 12.5px Cairo, sans-serif';
      const detailLine =
        wrapCanvasText(ctx, sess.detailNote, boxW - 32, 1)[0] || sess.detailNote;
      ctx.fillText(detailLine, x + boxW - 16, y + 96);
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 13px Cairo, sans-serif';
      ctx.fillText(defaultSubCaption, x + boxW - 16, y + 92);
    }

    // شريط دلالي سفلي
    ctx.fillStyle = sess.isExtra && isPresent ? '#22D3EE' : accent;
    ctx.beginPath();
    ctx.roundRect(x + 12, y + boxH - 6, boxW - 24, 3.5, 2);
    ctx.fill();
    ctx.restore();
  });

  // 7. التذييل الرسمي
  const footerLineY = logicalHeight - 70;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(54, footerLineY);
  ctx.lineTo(logicalWidth - 54, footerLineY);
  ctx.stroke();

  const footerTextY = logicalHeight - 42;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 15px Cairo, sans-serif';
  ctx.fillText('سجل حضور مستخرج من منصة مستر محمد الجزار للرياضيات', logicalWidth - 56, footerTextY);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#67E8F9';
  ctx.font = '800 15px Cairo, sans-serif';
  ctx.fillText(`إشراف: مستر محمد الجزار   |   ${TEACHER_PHONE_LOCAL}`, 56, footerTextY);
  ctx.restore();

  return { canvas, logicalWidth, logicalHeight };
}

/**
 * تنزيل Canvas كملف PNG عالي الدقة
 */
export function downloadCanvasAsPng(canvas: HTMLCanvasElement, baseFileName: string): void {
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = sanitizePdfFileName(baseFileName, 'png');
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * تحويل Canvas الفائق الدقة وتصديره كملف PDF احترافي جاهز للفتح والمشاركة والطباعة
 */
export function downloadCanvasAsPdf(
  canvas: HTMLCanvasElement,
  logicalWidth: number,
  logicalHeight: number,
  baseFileName: string
): void {
  const geom = computePdfPageGeometry(logicalWidth, logicalHeight);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [geom.pageWidthMm, geom.pageHeightMm],
    compress: true,
  });

  // خلفية كحلية متناسقة تغطي الصفحة بالكامل حتى لا تظهر حواف بيضاء أثناء الطباعة أو القراءة
  pdf.setFillColor(7, 17, 36);
  pdf.rect(0, 0, geom.pageWidthMm, geom.pageHeightMm, 'F');

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(
    imgData,
    'PNG',
    geom.drawXMm,
    geom.drawYMm,
    geom.drawWidthMm,
    geom.drawHeightMm,
    undefined,
    'FAST'
  );

  const safeName = sanitizePdfFileName(baseFileName, 'pdf');
  const pdfBlob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 5000);
}
