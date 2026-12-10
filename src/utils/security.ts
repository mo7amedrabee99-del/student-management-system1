export interface StudentLookupValidationResult {
  ok: boolean;
  grade: string;
  studentCode: string;
  errorAr?: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const DISALLOWED_PROTOTYPE_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

/**
 * Prevents prototype-pollution keys when storing dynamic map properties.
 */
export function isSafeRecordKey(key: string): boolean {
  const clean = String(key || '').trim();
  return Boolean(clean) && !DISALLOWED_PROTOTYPE_KEYS.has(clean);
}

/**
 * Normalizes Arabic-Indic and Extended Arabic-Indic numerals into standard ASCII digits.
 */
export function normalizeSecurityDigits(input: string): string {
  return String(input || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .trim();
}

/**
 * Strips null bytes, dangerous control characters, and Unicode BiDi override characters,
 * clamping length to avoid UI/payload abuse.
 */
export function sanitizeText(input: unknown, maxLength = 500): string {
  if (input === null || input === undefined) return '';
  const cleaned = String(input)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g, '')
    .trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Strictly validates an external link/image URL against an HTTPS-only allowlist.
 * Blocks javascript:, data:, vbscript:, file:, http:, and credentialed URLs.
 */
export function sanitizeExternalUrl(rawUrl: unknown, maxLength = 1500): string {
  const cleaned = sanitizeText(rawUrl, maxLength).replace(/[\r\n\t]/g, '');
  if (!cleaned) return '';

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE injection) if text starts
 * with =, +, -, @, tab, or carriage return.
 */
export function sanitizeCsvCell(input: unknown): string {
  const str = sanitizeText(input, 1000);
  if (!str) return '';
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Validates and normalizes student lookup inputs (grade name + student code).
 * Rejects control characters, angle brackets, slashes, path traversal, and oversized strings.
 */
export function validateStudentLookupInput(
  rawGrade: unknown,
  rawStudentCode: unknown
): StudentLookupValidationResult {
  const grade = sanitizeText(rawGrade, 80);
  if (!grade || grade.length < 3 || grade.length > 80) {
    return {
      ok: false,
      grade: '',
      studentCode: '',
      errorAr: 'يرجى اختيار الصف الدراسي بشكل صحيح.',
    };
  }

  // Only Arabic letters, Latin letters, digits, spaces, and hyphen are valid in grade names
  if (!/^[\u0600-\u06FFa-zA-Z0-9\s-]+$/.test(grade)) {
    return {
      ok: false,
      grade: '',
      studentCode: '',
      errorAr: 'اسم الصف الدراسي يحتوي على رموز غير مسموح بها.',
    };
  }

  const rawCodeSanitized = sanitizeText(rawStudentCode, 40).replace(/^#/, '');
  const normalizedCode = normalizeSecurityDigits(rawCodeSanitized);

  if (!normalizedCode) {
    return {
      ok: false,
      grade,
      studentCode: '',
      errorAr: 'يرجى كتابة كود الطالب أولاً.',
    };
  }

  if (normalizedCode.length > 32 || !/^[a-zA-Z0-9_-]+$/.test(normalizedCode)) {
    return {
      ok: false,
      grade,
      studentCode: '',
      errorAr: 'كود الطالب يجب أن يتكون من أرقام أو حروف صالحة فقط بدون رموز خاصة.',
    };
  }

  return {
    ok: true,
    grade,
    studentCode: normalizedCode,
  };
}

/**
 * Redacts private student codes from public Honor Roll payloads before sending to clients.
 */
export function redactHonorRollStudents<T extends { studentCode?: string }>(
  students: T[]
): T[] {
  if (!Array.isArray(students)) return [];
  return students.map((student) => ({
    ...student,
    studentCode: '',
  }));
}

/**
 * Memory-bounded sliding-window rate limiter safe from prototype pollution and unbounded growth.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: { maxRequests: number; windowMs: number; maxKeys?: number }) {
    this.maxRequests = Math.max(1, options.maxRequests);
    this.windowMs = Math.max(1000, options.windowMs);
    this.maxKeys = Math.max(100, options.maxKeys ?? 5000);
  }

  check(rawKey: string, nowMs: number = Date.now()): RateLimitDecision {
    const key = sanitizeText(rawKey, 128) || 'anonymous';
    const cutoff = nowMs - this.windowMs;
    const prevTimestamps = this.buckets.get(key) || [];
    const activeTimestamps = prevTimestamps.filter((ts) => ts > cutoff);

    if (activeTimestamps.length >= this.maxRequests) {
      const oldestTs = activeTimestamps[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldestTs + this.windowMs - nowMs);
      this.buckets.set(key, activeTimestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    activeTimestamps.push(nowMs);
    this.buckets.delete(key);
    this.buckets.set(key, activeTimestamps);
    this.evictIfNeeded(nowMs);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      retryAfterSeconds: 0,
    };
  }

  private evictIfNeeded(nowMs: number) {
    if (this.buckets.size <= this.maxKeys) return;
    const cutoff = nowMs - this.windowMs;
    for (const [k, list] of this.buckets.entries()) {
      const newest = list[list.length - 1] ?? 0;
      if (newest <= cutoff || this.buckets.size > this.maxKeys) {
        this.buckets.delete(k);
      }
      if (this.buckets.size <= Math.floor(this.maxKeys * 0.8)) {
        break;
      }
    }
  }
}

interface FailureRecord {
  failures: number[];
  blockedUntil: number;
}

/**
 * Protects against brute-force / enumeration of student codes by locking out repeated
 * invalid code guesses within a sliding window while resetting on verified matches.
 */
export class FailedLookupProtector {
  private readonly maxFailures: number;
  private readonly windowMs: number;
  private readonly lockoutMs: number;
  private readonly maxKeys: number;
  private readonly records = new Map<string, FailureRecord>();

  constructor(options?: {
    maxFailures?: number;
    windowMs?: number;
    lockoutMs?: number;
    maxKeys?: number;
  }) {
    this.maxFailures = Math.max(2, options?.maxFailures ?? 8);
    this.windowMs = Math.max(5000, options?.windowMs ?? 5 * 60 * 1000);
    this.lockoutMs = Math.max(5000, options?.lockoutMs ?? 3 * 60 * 1000);
    this.maxKeys = Math.max(100, options?.maxKeys ?? 5000);
  }

  checkBlocked(rawKey: string, nowMs: number = Date.now()): RateLimitDecision {
    const key = sanitizeText(rawKey, 128) || 'anonymous';
    const record = this.records.get(key);
    if (!record) {
      return { allowed: true, remaining: this.maxFailures, retryAfterSeconds: 0 };
    }

    if (record.blockedUntil > nowMs) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil((record.blockedUntil - nowMs) / 1000),
      };
    }

    const cutoff = nowMs - this.windowMs;
    const activeFailures = record.failures.filter((ts) => ts > cutoff);
    if (activeFailures.length === 0) {
      this.records.delete(key);
      return { allowed: true, remaining: this.maxFailures, retryAfterSeconds: 0 };
    }

    record.failures = activeFailures;
    record.blockedUntil = 0;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxFailures - activeFailures.length),
      retryAfterSeconds: 0,
    };
  }

  recordFailure(rawKey: string, nowMs: number = Date.now()): RateLimitDecision {
    const key = sanitizeText(rawKey, 128) || 'anonymous';
    const cutoff = nowMs - this.windowMs;
    const existing = this.records.get(key);
    const activeFailures = (existing?.failures || []).filter((ts) => ts > cutoff);
    activeFailures.push(nowMs);

    let blockedUntil = existing?.blockedUntil ?? 0;
    if (activeFailures.length >= this.maxFailures) {
      blockedUntil = nowMs + this.lockoutMs;
    }

    this.records.delete(key);
    this.records.set(key, { failures: activeFailures, blockedUntil });
    this.evictIfNeeded(nowMs);

    if (blockedUntil > nowMs) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil((blockedUntil - nowMs) / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxFailures - activeFailures.length),
      retryAfterSeconds: 0,
    };
  }

  recordSuccess(rawKey: string): void {
    const key = sanitizeText(rawKey, 128) || 'anonymous';
    this.records.delete(key);
  }

  private evictIfNeeded(nowMs: number) {
    if (this.records.size <= this.maxKeys) return;
    const cutoff = nowMs - this.windowMs;
    for (const [k, rec] of this.records.entries()) {
      const latest = rec.failures[rec.failures.length - 1] ?? 0;
      if ((rec.blockedUntil <= nowMs && latest <= cutoff) || this.records.size > this.maxKeys) {
        this.records.delete(k);
      }
      if (this.records.size <= Math.floor(this.maxKeys * 0.8)) {
        break;
      }
    }
  }
}
