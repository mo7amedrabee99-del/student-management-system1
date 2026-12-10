import test from 'node:test';
import assert from 'node:assert/strict';
import { computePdfPageGeometry, sanitizePdfFileName } from './pdfExport.ts';

test('computePdfPageGeometry fits standard certificate inside portrait A4 without splitting', () => {
  const geom = computePdfPageGeometry(1240, 1180);
  assert.equal(geom.pageWidthMm, 210);
  assert.equal(geom.pageHeightMm, 297);
  assert.equal(geom.drawXMm, 5);
  assert.equal(geom.drawWidthMm, 200);
  assert.ok(geom.drawHeightMm < 287);
  assert.ok(geom.drawYMm > 5);
});

test('computePdfPageGeometry expands single-page height smoothly for tall score sheets', () => {
  const geom = computePdfPageGeometry(1240, 2200);
  assert.equal(geom.pageWidthMm, 210);
  assert.ok(geom.pageHeightMm > 297);
  assert.equal(geom.drawXMm, 5);
  assert.equal(geom.drawYMm, 5);
  assert.equal(geom.drawWidthMm, 200);
});

test('sanitizePdfFileName keeps Arabic letters safe while stripping OS forbidden chars', () => {
  const name = sanitizePdfFileName('شهادة / أحلام: شريف * 2026', 'pdf');
  assert.equal(name, 'شهادة-أحلام-شريف-2026.pdf');

  const emptyFallback = sanitizePdfFileName('///', 'pdf');
  assert.equal(emptyFallback, 'student-report.pdf');
});
