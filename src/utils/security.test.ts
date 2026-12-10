import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FailedLookupProtector,
  SlidingWindowRateLimiter,
  isSafeRecordKey,
  normalizeSecurityDigits,
  redactHonorRollStudents,
  sanitizeCsvCell,
  sanitizeExternalUrl,
  sanitizeText,
  validateStudentLookupInput,
} from './security.ts';

test('normalizeSecurityDigits converts Arabic and Persian digits cleanly', () => {
  assert.equal(normalizeSecurityDigits(' ٠٧٧٠٧٧ '), '077077');
  assert.equal(normalizeSecurityDigits('۱۲۳۴'), '1234');
});

test('sanitizeText strips control chars, BiDi overrides, and enforces maxLength', () => {
  const dirty = 'أحمد\u0000\u202E محمد\u200F';
  assert.equal(sanitizeText(dirty, 50), 'أحمد محمد');
  assert.equal(sanitizeText('abcdef', 3), 'abc');
});

test('sanitizeExternalUrl accepts strict https URLs and rejects unsafe schemes', () => {
  assert.equal(
    sanitizeExternalUrl('https://lh3.googleusercontent.com/d/abc1234567890=w1600'),
    'https://lh3.googleusercontent.com/d/abc1234567890=w1600'
  );
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('http://example.com/file.jpg'), '');
  assert.equal(sanitizeExternalUrl('https://user:pass@example.com/a'), '');
  assert.equal(sanitizeExternalUrl('https://localhost/secret'), '');
});

test('sanitizeCsvCell neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0");
  assert.equal(sanitizeCsvCell('+1+1'), "'+1+1");
  assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('أحمد علي'), 'أحمد علي');
});

test('isSafeRecordKey blocks prototype pollution property names', () => {
  assert.equal(isSafeRecordKey('__proto__'), false);
  assert.equal(isSafeRecordKey('constructor'), false);
  assert.equal(isSafeRecordKey('prototype'), false);
  assert.equal(isSafeRecordKey('g4_primary_401'), true);
});

test('validateStudentLookupInput accepts valid Arabic grade & codes and rejects injection payloads', () => {
  const valid = validateStudentLookupInput('الأول الإعدادي', '٠٧٧٠٧٧');
  assert.equal(valid.ok, true);
  assert.equal(valid.grade, 'الأول الإعدادي');
  assert.equal(valid.studentCode, '077077');

  const withHash = validateStudentLookupInput('الرابع الابتدائي', '#401');
  assert.equal(withHash.ok, true);
  assert.equal(withHash.studentCode, '401');

  assert.equal(validateStudentLookupInput('الأول الإعدادي', '<script>').ok, false);
  assert.equal(validateStudentLookupInput('الأول الإعدادي', '../etc/passwd').ok, false);
  assert.equal(validateStudentLookupInput('الأول الإعدادي', '101 OR 1=1').ok, false);
  assert.equal(validateStudentLookupInput('../../secret', '101').ok, false);
  assert.equal(validateStudentLookupInput('الأول الإعدادي', '').ok, false);
});

test('redactHonorRollStudents strips all student codes from public payload', () => {
  const redacted = redactHonorRollStudents([
    { rank: 1, studentCode: '077077', studentName: 'أحلام شريف' },
    { rank: 2, studentCode: '101', studentName: 'يوسف طارق' },
  ]);
  assert.equal(redacted[0].studentCode, '');
  assert.equal(redacted[1].studentCode, '');
  assert.equal(redacted[0].studentName, 'أحلام شريف');
});

test('SlidingWindowRateLimiter enforces per-window quotas and frees slots after window expires', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 3, windowMs: 10_000, maxKeys: 100 });
  const t0 = 1_000_000;
  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 100).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 200).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 9);

  // Separate IP remains unaffected
  assert.equal(limiter.check('5.6.7.8', t0 + 300).allowed, true);

  // Original IP unlocks once window passes
  assert.equal(limiter.check('1.2.3.4', t0 + 10_500).allowed, true);
});

test('FailedLookupProtector locks repeated failed guesses and clears streak on success', () => {
  const protector = new FailedLookupProtector({
    maxFailures: 3,
    windowMs: 60_000,
    lockoutMs: 120_000,
    maxKeys: 100,
  });
  const t0 = 2_000_000;

  assert.equal(protector.recordFailure('ip_a', t0).allowed, true);
  assert.equal(protector.recordFailure('ip_a', t0 + 1000).allowed, true);
  const third = protector.recordFailure('ip_a', t0 + 2000);
  assert.equal(third.allowed, false);
  assert.equal(third.retryAfterSeconds, 120);
  assert.equal(protector.checkBlocked('ip_a', t0 + 30_000).allowed, false);

  // Unlocked after lockoutMs
  assert.equal(protector.checkBlocked('ip_a', t0 + 123_000).allowed, true);

  // Success resets previous failures
  protector.recordFailure('ip_b', t0);
  protector.recordFailure('ip_b', t0 + 1000);
  protector.recordSuccess('ip_b');
  assert.equal(protector.recordFailure('ip_b', t0 + 2000).allowed, true);
});
