import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACADEMIC_MONTHS_ORDER,
  MonthlyAttendanceRecord,
  buildStudentAttendanceData,
  computeAttendanceTermInsights,
  deriveScheduleDaysLabelFromIsoDates,
  extractAttendanceEventsFromNotes,
  formatArabicSessionCount,
  parseAttendanceArchiveRows,
  parseAttendanceCellStatus,
  parseAttendanceDatabaseRows,
  parseFlexibleAttendanceDateToIso,
} from './attendance';

test('parseAttendanceCellStatus handles explicit sheet tokens including لم يسجل في النظام', () => {
  assert.equal(parseAttendanceCellStatus('حاضر'), 'present');
  assert.equal(parseAttendanceCellStatus('حضرت جزء من الحصة.'), 'present');
  assert.equal(parseAttendanceCellStatus('غائب'), 'absent');
  assert.equal(parseAttendanceCellStatus('متأخر'), 'late');
  assert.equal(parseAttendanceCellStatus('معذور'), 'excused');
  assert.equal(parseAttendanceCellStatus('حصة ملغاة'), 'cancelled');
  assert.equal(parseAttendanceCellStatus('إجازة رسمية'), 'cancelled');
  assert.equal(parseAttendanceCellStatus('لم يسجل في النظام'), 'upcoming');
  assert.equal(parseAttendanceCellStatus(''), null);
});

test('parseFlexibleAttendanceDateToIso extracts dates wrapped in parentheses or punctuation', () => {
  assert.equal(parseFlexibleAttendanceDateToIso('الحصة الإضافية (27/11)', 11, 2026), '2026-11-27');
  assert.equal(parseFlexibleAttendanceDateToIso('الجمعة 27/11:', 11, 2026), '2026-11-27');
  assert.equal(parseFlexibleAttendanceDateToIso('27/11/2026', 11, 2026), '2026-11-27');
});

test('parseAttendanceDatabaseRows extracts cross-grade student attendance records including extra columns', () => {
  const rows = [
    [
      'المفتاح',
      'الصف',
      'الشهر',
      'كود الطالب',
      'الحصة 1',
      'الحصة 2',
      'الحصة 3',
      'الحصة 4',
      'الحصة 5',
      'الحصة 6',
      'الحصة 7',
      'الحصة 8',
      'الحصة الإضافية (27/11)',
      'آخر تحديث',
    ],
    [
      'الأول الإعدادي_نوفمبر_508763',
      'الأول الإعدادي',
      'نوفمبر',
      '508763',
      'حاضر',
      'غائب',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      '2026/11/27',
    ],
  ];

  const entries = parseAttendanceDatabaseRows(rows);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].grade, 'الأول الإعدادي');
  assert.equal(entries[0].monthNumber, 11);
  assert.equal(entries[0].studentCode, '508763');
  assert.equal(entries[0].statuses.length, 9);
  assert.equal(entries[0].statuses[0], 'present');
  assert.equal(entries[0].statuses[1], 'absent');
  assert.equal(entries[0].statuses[8], 'present');
  assert.equal(entries[0].sessionColumns[8].isExtra, true);
  assert.equal(entries[0].sessionColumns[8].parsedIsoDate, '2026-11-27');
  assert.equal(entries[0].lastUpdated, '27/11/2026');
});

test('parseAttendanceArchiveRows reads active month, session dates, and student rows', () => {
  const rows = [
    ['', 'لوحة متابعة الحضور'],
    ['', 'الشهر الدراسي', '', 'التاريخ'],
    ['', 'نوفمبر', '', '2026-11-13'],
    [],
    ['', '📅 تواريخ الحصص:', '', '', '', '2026-11-02', '2026-11-05', '2026-11-09', '2026-11-12'],
    ['', 'م', 'كود الطالب', 'اسم الطالب', 'المجموعة', 'الحصة 1', 'الحصة 2', 'الحصة 3', 'الحصة 4'],
    ['', '1', '456231', 'احمد فاضل احمد', 'مجموعة السبت', 'حاضر', 'حاضر', 'حصة ملغاة', 'لم يسجل في النظام'],
  ];

  const parsed = parseAttendanceArchiveRows(rows, new Date(2026, 10, 13));
  assert.equal(parsed.activeSheetMonth, 11);
  assert.equal(parsed.sheetTodayIso, '2026-11-13');
  assert.deepEqual(parsed.parsedIsoDates, [
    '2026-11-02',
    '2026-11-05',
    '2026-11-09',
    '2026-11-12',
  ]);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].studentCode, '456231');
  assert.equal(parsed.rows[0].statuses[2], 'cancelled');
  assert.equal(parsed.rows[0].statuses[3], 'upcoming');
});

test('extractAttendanceEventsFromNotes parses multi-part dated notes without confusing quiz fractions', () => {
  const events = extractAttendanceEventsFromNotes(
    ['الثلاثاء 17/11: تذكير بالالتزام بالواجب.الجمعة 27/11 (حصة إضافية): حضرت جزء من الحصة.'],
    [{ title: 'كويز 9/10', value: '1' }],
    '2026-11-27'
  );

  assert.equal(events.length, 2);
  assert.equal(events[0].isoDate, '2026-11-17');
  assert.equal(events[0].status, null);
  assert.equal(events[0].detailNote, 'تذكير بالالتزام بالواجب');

  assert.equal(events[1].isoDate, '2026-11-27');
  assert.equal(events[1].isExtra, true);
  assert.equal(events[1].status, 'present');
  assert.equal(events[1].detailNote, 'حضرت جزء من الحصة');
});

test('buildStudentAttendanceData merges extra session column + dated note without duplicating 27/11', () => {
  const dbEntries = parseAttendanceDatabaseRows([
    [
      'المفتاح',
      'الصف',
      'الشهر',
      'كود الطالب',
      'الحصة 1',
      'الحصة 2',
      'الحصة 3',
      'الحصة 4',
      'الحصة 5',
      'الحصة 6',
      'الحصة 7',
      'الحصة 8',
      'الحصة الإضافية (27/11)',
      'آخر تحديث',
    ],
    [
      'الأول الإعدادي_نوفمبر_508763',
      'الأول الإعدادي',
      'نوفمبر',
      '508763',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      '2026/11/27',
    ],
  ]);

  const { attendance } = buildStudentAttendanceData({
    student: {
      id: '508763',
      name: 'جنات احمد السواح',
      grade: 'الأول الإعدادي',
      rawGroup: 'الأحد والأربعاء',
      note: 'الجمعة 27/11 (حصة إضافية): حضرت جزء من الحصة.',
    },
    databaseEntries: dbEntries,
    referenceDate: new Date(2026, 10, 27),
  });

  const nov = attendance.months[11];
  assert.equal(nov.sessions.length, 9);
  const extraSess = nov.sessions[8];
  assert.equal(extraSess.isoDate, '2026-11-27');
  assert.equal(extraSess.isExtra, true);
  assert.equal(extraSess.status, 'present');
  assert.equal(extraSess.statusLabelAr, 'حضر');
  assert.equal(extraSess.detailNote, 'حضرت جزء من الحصة');
  assert.equal(nov.presentCount, 9);
});

test('buildStudentAttendanceData excludes cancelled sessions from attendance percentage', () => {
  const dbEntries = parseAttendanceDatabaseRows([
    [
      'المفتاح',
      'الصف',
      'الشهر',
      'كود الطالب',
      'الحصة 1',
      'الحصة 2',
      'الحصة 3',
      'الحصة 4',
      'الحصة 5',
      'الحصة 6',
      'الحصة 7',
      'الحصة 8',
    ],
    [
      'الرابع الابتدائي_نوفمبر_456231',
      'الرابع الابتدائي',
      'نوفمبر',
      '456231',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حاضر',
      'حصة ملغاة',
      'لم يسجل في النظام',
      'لم يسجل في النظام',
    ],
  ]);

  const { attendance } = buildStudentAttendanceData({
    student: {
      id: '456231',
      name: 'احمد فاضل احمد',
      grade: 'الرابع الابتدائي',
      rawGroup: 'السبت والثلاثاء',
    },
    databaseEntries: dbEntries,
    referenceDate: new Date(2026, 10, 27),
  });

  const nov = attendance.months[11];
  assert.equal(nov.sessions[5].status, 'cancelled');
  assert.equal(nov.sessions[5].statusLabelAr, 'حصة ملغاة');
  assert.equal(nov.cancelledCount, 1);
  assert.equal(nov.recordedCount, 5);
  assert.equal(nov.attendancePercentage, 100);
});

test('computeAttendanceTermInsights calculates streak stopping at last absence and cumulative metrics', () => {
  const monthsMap: Record<number, MonthlyAttendanceRecord> = {};
  for (const m of ACADEMIC_MONTHS_ORDER) {
    monthsMap[m] = {
      monthNumber: m,
      monthNameAr: '',
      monthDisplayTitle: '',
      year: 2026,
      sessions: [],
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      excusedCount: 0,
      upcomingCount: 0,
      recordedCount: 0,
      attendancePercentage: 100,
      commitmentBadge: '',
      hasSheetRecords: false,
      lastUpdated: '',
    };
  }

  monthsMap[11] = {
    ...monthsMap[11],
    presentCount: 3,
    absentCount: 1,
    recordedCount: 4,
    attendancePercentage: 75,
    hasSheetRecords: true,
    sessions: [
      {
        sessionIndex: 1,
        sessionTitle: 'الحصة 1',
        isoDate: '2026-11-02',
        dayNameAr: 'الإثنين',
        shortDate: '2/11',
        status: 'present',
        statusLabelAr: 'حضر',
        fullSentenceAr: 'حضر يوم الإثنين 2/11',
        isExplicitFromSheet: true,
      },
      {
        sessionIndex: 2,
        sessionTitle: 'الحصة 2',
        isoDate: '2026-11-05',
        dayNameAr: 'الخميس',
        shortDate: '5/11',
        status: 'absent',
        statusLabelAr: 'غاب',
        fullSentenceAr: 'غاب يوم الخميس 5/11',
        isExplicitFromSheet: true,
      },
      {
        sessionIndex: 3,
        sessionTitle: 'الحصة 3',
        isoDate: '2026-11-09',
        dayNameAr: 'الإثنين',
        shortDate: '9/11',
        status: 'present',
        statusLabelAr: 'حضر',
        fullSentenceAr: 'حضر يوم الإثنين 9/11',
        isExplicitFromSheet: true,
      },
      {
        sessionIndex: 4,
        sessionTitle: 'الحصة 4',
        isoDate: '2026-11-12',
        dayNameAr: 'الخميس',
        shortDate: '12/11',
        status: 'present',
        statusLabelAr: 'حضر',
        fullSentenceAr: 'حضر يوم الخميس 12/11',
        isExplicitFromSheet: true,
      },
    ],
  };

  monthsMap[10] = {
    ...monthsMap[10],
    presentCount: 8,
    recordedCount: 8,
    hasSheetRecords: false,
  };

  const insights = computeAttendanceTermInsights(monthsMap);
  assert.equal(insights.consecutivePresentStreak, 2);
  assert.equal(insights.totalRecordedPresent, 3);
  assert.equal(insights.totalRecordedAbsent, 1);
  assert.equal(insights.totalRecordedSessions, 4);
  assert.equal(insights.overallTermAttendancePercentage, 75);
});

test('deriveScheduleDaysLabelFromIsoDates infers Mon/Thu accurately from November sheet dates', () => {
  assert.equal(
    deriveScheduleDaysLabelFromIsoDates([
      '2026-11-02',
      '2026-11-05',
      '2026-11-09',
      '2026-11-12',
    ]),
    'الإثنين والخميس'
  );
});

test('formatArabicSessionCount follows natural Arabic plural grammar', () => {
  assert.equal(formatArabicSessionCount(0), '0 حصة');
  assert.equal(formatArabicSessionCount(1, true), 'حصة واحدة متتالية');
  assert.equal(formatArabicSessionCount(2, true), 'حصتان متتاليتان');
  assert.equal(formatArabicSessionCount(4, true), '4 حصص متتالية');
  assert.equal(formatArabicSessionCount(12, false), '12 حصة');
});
