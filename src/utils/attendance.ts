export type AttendanceSessionStatus =
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'cancelled'
  | 'upcoming';

export interface AttendanceSessionItem {
  sessionIndex: number;
  sessionTitle: string;
  isoDate: string;
  dayNameAr: string;
  shortDate: string;
  status: AttendanceSessionStatus;
  statusLabelAr: string;
  fullSentenceAr: string;
  isExplicitFromSheet: boolean;
  isExtra?: boolean;
  detailNote?: string;
}

export interface MonthlyAttendanceRecord {
  monthNumber: number;
  monthNameAr: string;
  monthDisplayTitle: string;
  year: number;
  sessions: AttendanceSessionItem[];
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  cancelledCount?: number;
  upcomingCount: number;
  recordedCount: number;
  attendancePercentage: number;
  commitmentBadge: string;
  hasSheetRecords: boolean;
  lastUpdated: string;
}

export interface StudentAttendanceData {
  studentId: string;
  studentName: string;
  grade: string;
  scheduleDaysLabel: string;
  currentMonthNumber: number;
  availableMonths: number[];
  months: Record<number, MonthlyAttendanceRecord>;
  consecutivePresentStreak: number;
  totalRecordedPresent: number;
  totalRecordedAbsent: number;
  totalRecordedSessions: number;
  overallTermAttendancePercentage: number;
  lastUpdatedDate: string;
}

export interface AttendanceDatabaseSessionColumn {
  headerTitle: string;
  parsedIsoDate: string | null;
  isExtra: boolean;
  status: AttendanceSessionStatus | null;
}

export interface AttendanceDatabaseEntry {
  grade: string;
  monthNumber: number;
  studentCode: string;
  statuses: Array<AttendanceSessionStatus | null>;
  sessionColumns: AttendanceDatabaseSessionColumn[];
  extraNote?: string;
  lastUpdated: string;
}

export interface ParsedAttendanceArchive {
  activeSheetMonth: number | null;
  sheetTodayIso: string;
  parsedIsoDates: string[];
  columnIsoDates?: Array<string | null>;
  sessionHeaders?: string[];
  sessionIsExtra?: boolean[];
  rows: Array<{
    studentCode: string;
    group: string;
    statuses: Array<AttendanceSessionStatus | null>;
  }>;
}

export interface ExtractedNoteAttendanceEvent {
  isoDate: string;
  monthNumber: number;
  title: string;
  status: AttendanceSessionStatus | null;
  detailNote: string;
  isExtra: boolean;
}

export const ARABIC_MONTH_NAMES: Record<number, string> = {
  1: 'يناير',
  2: 'فبراير',
  3: 'مارس',
  4: 'أبريل',
  5: 'مايو',
  6: 'يونيو',
  7: 'يوليو',
  8: 'أغسطس',
  9: 'سبتمبر',
  10: 'أكتوبر',
  11: 'نوفمبر',
  12: 'ديسمبر',
};

export const ACADEMIC_MONTHS_ORDER: number[] = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];

const ARABIC_WEEKDAY_NAMES: Record<number, string> = {
  0: 'الأحد',
  1: 'الإثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت',
};

export function normalizeAttendanceDigits(input: string): string {
  return String(input || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .trim();
}

export function normalizeAttendanceArabicText(input: string): string {
  return String(input || '')
    .replace(/^الصف\s+/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMatchingAttendanceStudentCode(rowCodeRaw: string, targetCodeRaw: string): boolean {
  const cleanRow = normalizeAttendanceDigits(rowCodeRaw);
  const cleanTarget = normalizeAttendanceDigits(targetCodeRaw);
  if (!cleanRow || !cleanTarget) return false;
  if (cleanRow === cleanTarget) return true;
  if (/^\d+$/.test(cleanRow) && /^\d+$/.test(cleanTarget)) {
    return cleanRow.replace(/^0+/, '') === cleanTarget.replace(/^0+/, '');
  }
  return false;
}

export function parseArabicAttendanceMonthName(raw: string): number | null {
  const norm = normalizeAttendanceArabicText(raw);
  if (!norm) return null;
  if (norm.includes('يناير') || norm === '1' || norm.includes('شهر 1')) return 1;
  if (norm.includes('فبراير') || norm === '2' || norm.includes('شهر 2')) return 2;
  if (norm.includes('مارس') || norm === '3' || norm.includes('شهر 3')) return 3;
  if (norm.includes('ابريل') || norm === '4' || norm.includes('شهر 4')) return 4;
  if (norm.includes('مايو') || norm === '5' || norm.includes('شهر 5')) return 5;
  if (norm.includes('يونيو') || norm === '6' || norm.includes('شهر 6')) return 6;
  if (norm.includes('يوليو') || norm === '7' || norm.includes('شهر 7')) return 7;
  if (norm.includes('اغسطس') || norm === '8' || norm.includes('شهر 8')) return 8;
  if (norm.includes('سبتمبر') || norm === '9' || norm.includes('شهر 9')) return 9;
  if (norm.includes('اكتوبر') || norm === '10' || norm.includes('شهر 10')) return 10;
  if (norm.includes('نوفمبر') || norm === '11' || norm.includes('شهر 11')) return 11;
  if (norm.includes('ديسمبر') || norm === '12' || norm.includes('شهر 12')) return 12;
  return null;
}

export function parseAttendanceCellStatus(rawCell: string): AttendanceSessionStatus | null {
  const trimmed = String(rawCell || '').trim();
  if (!trimmed || trimmed === '-' || trimmed === '—') return null;
  const norm = normalizeAttendanceArabicText(trimmed).toLowerCase();

  if (
    norm.includes('ملغاه') ||
    norm.includes('ملغي') ||
    norm.includes('الغاء') ||
    norm.includes('اجازه') ||
    norm.includes('عطله') ||
    norm.includes('مؤجل') ||
    norm.includes('تاجيل')
  ) {
    return 'cancelled';
  }
  if (
    norm.includes('لم يسجل') ||
    norm.includes('لم تحن') ||
    norm.includes('قادم') ||
    norm.includes('منتظر')
  ) {
    return 'upcoming';
  }
  if (
    norm.includes('غائب') ||
    norm.includes('غاب') ||
    norm.includes('غياب') ||
    norm === '✗' ||
    norm === '✘' ||
    norm === 'x' ||
    norm === '0' ||
    norm === 'لا'
  ) {
    return 'absent';
  }
  if (norm.includes('متاخر') || norm.includes('تاخير') || norm.includes('تاخر')) {
    return 'late';
  }
  if (norm.includes('معذور') || norm.includes('بعذر') || norm.includes('عذر') || norm.includes('اذن')) {
    return 'excused';
  }
  if (
    norm.includes('حاضر') ||
    norm.includes('حضر') ||
    norm.includes('حضور') ||
    norm.includes('جزء من الحصه') ||
    norm === '✓' ||
    norm === '✔' ||
    norm === '1' ||
    norm === 'نعم'
  ) {
    return 'present';
  }
  return null;
}

export function formatAttendanceDisplayDate(rawDate: string): string {
  const clean = normalizeAttendanceDigits(rawDate).trim();
  if (!clean || clean === '-') return '';

  const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}/${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
  }

  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
  }

  return clean;
}

export function parseFlexibleAttendanceDateToIso(
  rawDateStr: string,
  fallbackMonth: number,
  fallbackYear: number
): string | null {
  const clean = normalizeAttendanceDigits(rawDateStr).trim();
  if (!clean) return null;

  const isoMatch = clean.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmyMatch = clean.match(/(?:^|[\s([،:\-])(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?=$|[\s)\]،.:؛\-])/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmMatch = clean.match(/(?:^|[\s([،:\-])(\d{1,2})[/-](\d{1,2})(?=$|[\s)\]،.:؛\-])/);
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = Number(dmMatch[2]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const y = m >= 8 ? (fallbackMonth >= 8 ? fallbackYear : fallbackYear - 1) : fallbackYear;
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

export function formatIsoDateDetails(isoDate: string): {
  dayNameAr: string;
  shortDate: string;
  monthNumber: number;
  year: number;
} {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] || 2026;
  const monthNumber = parts[1] || 11;
  const day = parts[2] || 1;
  const dt = new Date(Date.UTC(year, monthNumber - 1, day));
  const dow = dt.getUTCDay();
  const dayNameAr = ARABIC_WEEKDAY_NAMES[dow] || 'اليوم';
  const shortDate = `${day}/${monthNumber}`;
  return { dayNameAr, shortDate, monthNumber, year };
}

export function buildAttendanceStatusPresentation(
  status: AttendanceSessionStatus,
  dayNameAr: string,
  shortDate: string
): { statusLabelAr: string; fullSentenceAr: string } {
  switch (status) {
    case 'present':
      return {
        statusLabelAr: 'حضر',
        fullSentenceAr: `حضر يوم ${dayNameAr} ${shortDate}`,
      };
    case 'absent':
      return {
        statusLabelAr: 'غاب',
        fullSentenceAr: `غاب يوم ${dayNameAr} ${shortDate}`,
      };
    case 'late':
      return {
        statusLabelAr: 'متأخر',
        fullSentenceAr: `تأخر يوم ${dayNameAr} ${shortDate}`,
      };
    case 'excused':
      return {
        statusLabelAr: 'معذور',
        fullSentenceAr: `إذن يوم ${dayNameAr} ${shortDate}`,
      };
    case 'cancelled':
      return {
        statusLabelAr: 'حصة ملغاة',
        fullSentenceAr: `حصة ملغاة يوم ${dayNameAr} ${shortDate}`,
      };
    default:
      return {
        statusLabelAr: 'لم تحن بعد',
        fullSentenceAr: `يوم ${dayNameAr} ${shortDate}`,
      };
  }
}

export function resolveStudentWeeklySchedule(
  gradeName: string,
  groupText: string
): { label: string; daysOfWeek: [number, number] } {
  const normGroup = normalizeAttendanceArabicText(groupText);
  if (normGroup.includes('احد') || normGroup.includes('اربعاء')) {
    return { label: 'الأحد والأربعاء', daysOfWeek: [0, 3] };
  }
  if (normGroup.includes('اثنين') || normGroup.includes('خميس')) {
    return { label: 'الإثنين والخميس', daysOfWeek: [1, 4] };
  }
  if (normGroup.includes('سبت') || normGroup.includes('ثلاثاء')) {
    return { label: 'السبت والثلاثاء', daysOfWeek: [6, 2] };
  }

  const normGrade = normalizeAttendanceArabicText(gradeName);
  if (
    normGrade.includes('السادس') ||
    normGrade.includes('الاول الثانوي') ||
    normGrade.includes('الثاني الثانوي')
  ) {
    return { label: 'الإثنين والخميس', daysOfWeek: [1, 4] };
  }
  return { label: 'السبت والثلاثاء', daysOfWeek: [6, 2] };
}

/**
 * استنتاج أيام الحصص الأسبوعية الفعلية من تواريخ الحصص المسجلة بالشيت
 */
export function deriveScheduleDaysLabelFromIsoDates(isoDates: string[]): string | null {
  if (!isoDates || isoDates.length === 0) return null;
  const counts = new Map<number, number>();
  for (const iso of isoDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const [y, m, d] = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    counts.set(dow, (counts.get(dow) || 0) + 1);
  }
  if (counts.size === 0) return null;
  const topDays = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([dow]) => dow);

  const has = (d: number) => topDays.includes(d);
  if (has(0) && has(3)) return 'الأحد والأربعاء';
  if (has(1) && has(4)) return 'الإثنين والخميس';
  if (has(6) && has(2)) return 'السبت والثلاثاء';
  if (topDays.length === 2) {
    return `${ARABIC_WEEKDAY_NAMES[topDays[0]] || ''} و${ARABIC_WEEKDAY_NAMES[topDays[1]] || ''}`.trim();
  }
  return ARABIC_WEEKDAY_NAMES[topDays[0]] || null;
}

/**
 * تنسيق صيغة الجمع العربي لعدد الحصص بشكل سليم نحوياً
 */
export function formatArabicSessionCount(count: number, consecutive = false): string {
  const n = Math.max(0, Math.floor(count));
  if (n === 1) {
    return consecutive ? 'حصة واحدة متتالية' : 'حصة واحدة';
  }
  if (n === 2) {
    return consecutive ? 'حصتان متتاليتان' : 'حصتان';
  }
  if (n >= 3 && n <= 10) {
    return consecutive ? `${n} حصص متتالية` : `${n} حصص`;
  }
  return consecutive ? `${n} حصة متتالية` : `${n} حصة`;
}

export function getAcademicYearForMonth(monthNumber: number, referenceTodayIso: string): number {
  const refYear = Number(referenceTodayIso.slice(0, 4)) || 2026;
  const refMonth = Number(referenceTodayIso.slice(5, 7)) || 11;
  const academicStartYear = refMonth >= 8 ? refYear : refYear - 1;
  return monthNumber >= 8 ? academicStartYear : academicStartYear + 1;
}

export function buildMonthScheduledDates(
  year: number,
  monthNumber: number,
  daysOfWeek: [number, number]
): string[] {
  const dates: string[] = [];
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(Date.UTC(year, monthNumber - 1, day));
    const dow = dt.getUTCDay();
    if (dow === daysOfWeek[0] || dow === daysOfWeek[1]) {
      const mm = String(monthNumber).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      dates.push(`${year}-${mm}-${dd}`);
      if (dates.length === 8) break;
    }
  }
  return dates;
}

function isExtraAttendanceColumnHeader(normHeader: string): boolean {
  if (
    normHeader.includes('اضاف') ||
    normHeader.includes('مراجع') ||
    normHeader.includes('تعويض') ||
    normHeader.includes('تكميل') ||
    normHeader.includes('تقويه') ||
    normHeader.includes('ورشه') ||
    normHeader.includes('استثنائ')
  ) {
    return true;
  }
  const numMatch = normHeader.match(/^الحصه\s*(\d+)/);
  if (numMatch && Number(numMatch[1]) > 8) {
    return true;
  }
  return false;
}

function cleanExtraSessionHeaderTitle(rawHeader: string, isExtra: boolean): string {
  const cleaned = String(rawHeader || '')
    .replace(/\(\s*\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\s*\)/g, '')
    .replace(/\(\s*\d{4}[/-]\d{1,2}[/-]\d{1,2}\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return isExtra ? 'حصة إضافية' : 'حصة';
  return cleaned;
}

function isAttendanceMetadataHeader(normHeader: string): boolean {
  return (
    normHeader === '' ||
    normHeader === 'م' ||
    normHeader.includes('المفتاح') ||
    normHeader === 'الصف' ||
    normHeader.includes('الصف الدراسي') ||
    normHeader === 'الشهر' ||
    normHeader.includes('الشهر الدراسي') ||
    normHeader.includes('كود') ||
    normHeader.includes('اسم الطالب') ||
    normHeader === 'الاسم' ||
    normHeader.includes('المجموعه') ||
    normHeader === 'مجموعه' ||
    normHeader.includes('اخر تحديث') ||
    normHeader.includes('تاريخ التحديث') ||
    normHeader.includes('ملاحظ') ||
    normHeader.includes('نسبه الحضور') ||
    normHeader.includes('اجمالي') ||
    normHeader.includes('عدد الحصص') ||
    normHeader.includes('التقييم') ||
    normHeader.includes('حاله الطالب')
  );
}

/**
 * تحليل صفوف ورقة "قاعدة بيانات الحضور" (تضم جميع الطلاب والحصص النظامية والإضافية عبر جميع الصفوف والشهور)
 */
export function parseAttendanceDatabaseRows(
  rows: string[][],
  referenceDate: Date = new Date()
): AttendanceDatabaseEntry[] {
  if (!rows || rows.length < 2) return [];
  const headers = (rows[0] || []).map((h) => String(h || '').trim());
  const defaultMonth = referenceDate.getMonth() + 1;
  const defaultYear = referenceDate.getFullYear();

  let gradeIdx = 1;
  let monthIdx = 2;
  let codeIdx = 3;
  let lastUpdatedIdx = -1;
  let noteIdx = -1;
  const sessionCols: Array<{ idx: number; headerTitle: string; isExtra: boolean }> = [];

  headers.forEach((h, idx) => {
    const norm = normalizeAttendanceArabicText(h);
    if (norm === 'الصف' || norm.includes('الصف الدراسي')) {
      gradeIdx = idx;
    } else if (norm === 'الشهر' || norm.includes('الشهر الدراسي')) {
      monthIdx = idx;
    } else if (norm.includes('كود')) {
      codeIdx = idx;
    } else if (norm.includes('اخر تحديث') || norm.includes('تاريخ التحديث')) {
      lastUpdatedIdx = idx;
    } else if (norm.includes('ملاحظ')) {
      noteIdx = idx;
    } else if (isAttendanceMetadataHeader(norm)) {
      // skip non-session metadata column
    } else if (
      norm.startsWith('الحصه') ||
      isExtraAttendanceColumnHeader(norm) ||
      Boolean(parseFlexibleAttendanceDateToIso(h, defaultMonth, defaultYear))
    ) {
      sessionCols.push({
        idx,
        headerTitle: h,
        isExtra: isExtraAttendanceColumnHeader(norm) || sessionCols.length >= 8,
      });
    }
  });

  const effectiveCols =
    sessionCols.length > 0
      ? sessionCols
      : [4, 5, 6, 7, 8, 9, 10, 11].map((idx, pos) => ({
          idx,
          headerTitle: headers[idx] || `الحصة ${pos + 1}`,
          isExtra: false,
        }));

  const entries: AttendanceDatabaseEntry[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;

    const studentCode = normalizeAttendanceDigits(String(row[codeIdx] || ''));
    if (!studentCode) continue;

    const grade = String(row[gradeIdx] || '').trim();
    const monthNum = parseArabicAttendanceMonthName(String(row[monthIdx] || ''));
    if (!monthNum) continue;

    const rawLastUpdated = lastUpdatedIdx !== -1 ? String(row[lastUpdatedIdx] || '').trim() : '';
    const lastUpdatedIso = rawLastUpdated
      ? parseFlexibleAttendanceDateToIso(rawLastUpdated, monthNum, defaultYear)
      : null;
    const rowYear = lastUpdatedIso ? Number(lastUpdatedIso.slice(0, 4)) : defaultYear;

    const sessionColumns: AttendanceDatabaseSessionColumn[] = effectiveCols.map((col, pos) => {
      const status = parseAttendanceCellStatus(String(row[col.idx] || ''));
      const isExtra = col.isExtra || pos >= 8;
      const parsedIsoDate = parseFlexibleAttendanceDateToIso(col.headerTitle, monthNum, rowYear);
      return {
        headerTitle: cleanExtraSessionHeaderTitle(col.headerTitle, isExtra),
        parsedIsoDate,
        isExtra,
        status,
      };
    });

    entries.push({
      grade,
      monthNumber: monthNum,
      studentCode,
      statuses: sessionColumns.map((c) => c.status),
      sessionColumns,
      extraNote: noteIdx !== -1 ? String(row[noteIdx] || '').trim() : undefined,
      lastUpdated: rawLastUpdated ? formatAttendanceDisplayDate(rawLastUpdated) : '',
    });
  }

  return entries;
}

/**
 * تحليل صفوف تبويب "أرشيف الحضور" (gid=213909958) بما في ذلك الأعمدة الإضافية إن وجدت
 */
export function parseAttendanceArchiveRows(
  rows: string[][],
  referenceDate: Date = new Date()
): ParsedAttendanceArchive {
  const currentMonthNumber = referenceDate.getMonth() + 1;
  const defaultTodayIso = `${referenceDate.getFullYear()}-${String(currentMonthNumber).padStart(
    2,
    '0'
  )}-${String(referenceDate.getDate()).padStart(2, '0')}`;

  if (!rows || rows.length === 0) {
    return {
      activeSheetMonth: null,
      sheetTodayIso: defaultTodayIso,
      parsedIsoDates: [],
      columnIsoDates: [],
      sessionHeaders: [],
      sessionIsExtra: [],
      rows: [],
    };
  }

  let activeSheetMonth: number | null = null;
  let sheetTodayIso = defaultTodayIso;

  for (let r = 0; r < Math.min(rows.length, 6); r++) {
    const row = rows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cellNorm = normalizeAttendanceArabicText(row[c] || '');
      if (cellNorm.includes('الشهر الدراسي') && rows[r + 1]?.[c]) {
        activeSheetMonth = parseArabicAttendanceMonthName(rows[r + 1][c]);
      }
      if (cellNorm.includes('التاريخ') && rows[r + 1]?.[c]) {
        const parsedToday = parseFlexibleAttendanceDateToIso(
          rows[r + 1][c],
          currentMonthNumber,
          referenceDate.getFullYear()
        );
        if (parsedToday) sheetTodayIso = parsedToday;
      }
    }
  }

  let datesRow: string[] = [];
  let headerRowIdx = -1;
  let codeColIdx = 2;
  let groupColIdx = 4;
  let sessionColIndices: number[] = [5, 6, 7, 8, 9, 10, 11, 12];

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r] || [];
    const joinedNorm = normalizeAttendanceArabicText(row.join(' '));
    if (joinedNorm.includes('تواريخ الحصص')) {
      datesRow = row;
    }
    if (
      joinedNorm.includes('كود الطالب') &&
      (joinedNorm.includes('الحصه 1') || joinedNorm.includes('اسم الطالب'))
    ) {
      headerRowIdx = r;
      const foundSessionCols: number[] = [];
      row.forEach((cell, cIdx) => {
        const cNorm = normalizeAttendanceArabicText(cell);
        if (cNorm.includes('كود')) codeColIdx = cIdx;
        else if (cNorm.includes('المجموعه') || cNorm === 'مجموعه') groupColIdx = cIdx;
        else if (
          !isAttendanceMetadataHeader(cNorm) &&
          (cNorm.startsWith('الحصه') ||
            isExtraAttendanceColumnHeader(cNorm) ||
            Boolean(parseFlexibleAttendanceDateToIso(cell, currentMonthNumber, referenceDate.getFullYear())))
        ) {
          foundSessionCols.push(cIdx);
        }
      });
      if (foundSessionCols.length > 0) {
        sessionColIndices = foundSessionCols;
      }
      break;
    }
  }

  const sessionHeaders: string[] = [];
  const sessionIsExtra: boolean[] = [];
  const columnIsoDates: Array<string | null> = [];
  const parsedIsoDates: string[] = [];

  sessionColIndices.forEach((cIdx, pos) => {
    const headerRaw = String(rows[headerRowIdx]?.[cIdx] || '').trim();
    const normH = normalizeAttendanceArabicText(headerRaw);
    const isExtra = isExtraAttendanceColumnHeader(normH) || pos >= 8;
    const rawD = String(datesRow[cIdx] || headerRaw).trim();
    const iso =
      parseFlexibleAttendanceDateToIso(
        rawD,
        activeSheetMonth || currentMonthNumber,
        referenceDate.getFullYear()
      ) ||
      parseFlexibleAttendanceDateToIso(
        headerRaw,
        activeSheetMonth || currentMonthNumber,
        referenceDate.getFullYear()
      );
    sessionHeaders.push(cleanExtraSessionHeaderTitle(headerRaw || `الحصة ${pos + 1}`, isExtra));
    sessionIsExtra.push(isExtra);
    columnIsoDates.push(iso);
    if (iso) parsedIsoDates.push(iso);
  });

  const startSearchRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 9;
  const studentRows: ParsedAttendanceArchive['rows'] = [];

  for (let r = startSearchRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const studentCode = normalizeAttendanceDigits(String(row[codeColIdx] || ''));
    if (!studentCode) continue;
    const group = String(row[groupColIdx] || '').trim();
    const statuses = sessionColIndices.map((cIdx) =>
      parseAttendanceCellStatus(String(row[cIdx] || ''))
    );
    studentRows.push({ studentCode, group, statuses });
  }

  return {
    activeSheetMonth,
    sheetTodayIso,
    parsedIsoDates,
    columnIsoDates,
    sessionHeaders,
    sessionIsExtra,
    rows: studentRows,
  };
}

const NOTE_ATTENDANCE_KEYWORDS = [
  'حصه',
  'اضاف',
  'مراجع',
  'تعويض',
  'حضر',
  'حضرت',
  'حاضر',
  'حضور',
  'غاب',
  'غابت',
  'غائب',
  'غياب',
  'متاخر',
  'تاخير',
  'معذور',
  'بعذر',
  'ملغاه',
  'ملغي',
  'اجازه',
  'السبت',
  'الاحد',
  'الاثنين',
  'الثلاثاء',
  'الاربعاء',
  'الخميس',
  'الجمعه',
];

/**
 * استخراج مواعيد الحصص الإضافية أو الملاحظات المؤرخة من عمود ملاحظات الطالب في شيت الدرجات
 * مثال: "الجمعة 27/11 (حصة إضافية): حضرت جزء من الحصة."
 */
export function extractAttendanceEventsFromNotes(
  noteTexts: string[],
  scores: Array<{ title: string; value: string | number }> = [],
  referenceTodayIso: string
): ExtractedNoteAttendanceEvent[] {
  const refYear = Number(referenceTodayIso.slice(0, 4)) || 2026;
  const refMonth = Number(referenceTodayIso.slice(5, 7)) || 11;
  const results: ExtractedNoteAttendanceEvent[] = [];

  for (const rawNote of noteTexts) {
    const trimmed = String(rawNote || '').trim();
    if (!trimmed) continue;

    // تقسيم الملاحظة المتعددة عند السطر الجديد أو الفواصل أو النقطة التي يسبقها اسم يوم/تاريخ
    const segments = trimmed
      .split(
        /\n+|\|+|[.؛]\s*(?=(?:السبت|الأحد|الاحد|الإثنين|الاثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه|\d{1,2}[/-]\d{1,2}))/
      )
      .map((s) => s.trim())
      .filter(Boolean);

    for (const segment of segments) {
      const segNorm = normalizeAttendanceArabicText(segment);
      const hasAttendanceContext = NOTE_ATTENDANCE_KEYWORDS.some((kw) => segNorm.includes(kw));
      if (!hasAttendanceContext) continue;

      const isoDate = parseFlexibleAttendanceDateToIso(segment, refMonth, refYear);
      if (!isoDate) continue;

      const monthNumber = Number(isoDate.slice(5, 7));
      const colonIdx = segment.indexOf(':');
      const headerPart = colonIdx !== -1 ? segment.slice(0, colonIdx).trim() : segment;
      const bodyPart =
        colonIdx !== -1
          ? segment
              .slice(colonIdx + 1)
              .replace(/\.+$/, '')
              .trim()
          : '';

      const isExtra =
        segNorm.includes('اضاف') ||
        segNorm.includes('تعويض') ||
        segNorm.includes('مراجع') ||
        segNorm.includes('ورشه');

      const parsedStatus =
        (bodyPart ? parseAttendanceCellStatus(bodyPart) : null) ||
        parseAttendanceCellStatus(headerPart) ||
        null;

      let title = isExtra ? 'حصة إضافية' : '';
      const parenMatch = headerPart.match(/\(([^)]+)\)/);
      if (parenMatch && parenMatch[1]) {
        const inner = parenMatch[1].trim();
        const innerNorm = normalizeAttendanceArabicText(inner);
        if (inner && !parseFlexibleAttendanceDateToIso(inner, refMonth, refYear)) {
          title = inner;
        } else if (innerNorm.includes('اضاف')) {
          title = 'حصة إضافية';
        }
      }

      results.push({
        isoDate,
        monthNumber,
        title: title || (isExtra ? 'حصة إضافية' : 'حصة'),
        status: parsedStatus || (isExtra ? 'present' : null),
        detailNote: bodyPart,
        isExtra,
      });
    }
  }

  for (const scoreItem of scores || []) {
    const rawValStr = String(scoreItem.value ?? '').trim();
    const titleStr = String(scoreItem.title ?? '').trim();
    if (!rawValStr && !titleStr) continue;

    const combinedNorm = normalizeAttendanceArabicText(`${titleStr} ${rawValStr}`);
    const hasAttendanceKeyword =
      combinedNorm.includes('حصه') ||
      combinedNorm.includes('اضاف') ||
      combinedNorm.includes('تعويض') ||
      combinedNorm.includes('حضور') ||
      combinedNorm.includes('غاب') ||
      combinedNorm.includes('غياب') ||
      combinedNorm.includes('ملغاه') ||
      combinedNorm.includes('ملغي');

    if (!hasAttendanceKeyword) continue;

    const customIso = parseFlexibleAttendanceDateToIso(
      `${titleStr} ${rawValStr}`,
      refMonth,
      refYear
    );
    const customStatus =
      parseAttendanceCellStatus(rawValStr) || parseAttendanceCellStatus(titleStr);

    if (customIso && customStatus && customStatus !== 'upcoming') {
      const isExtra = isExtraAttendanceColumnHeader(normalizeAttendanceArabicText(titleStr));
      results.push({
        isoDate: customIso,
        monthNumber: Number(customIso.slice(5, 7)),
        title: cleanExtraSessionHeaderTitle(titleStr, true),
        status: customStatus,
        detailNote: '',
        isExtra: isExtra || true,
      });
    }
  }

  return results;
}

/**
 * حساب سلسلة الالتزام المتتالية والإحصائيات التراكمية من الجلسات المسجلة فعلياً
 */
export function computeAttendanceTermInsights(monthsMap: Record<number, MonthlyAttendanceRecord>): {
  consecutivePresentStreak: number;
  totalRecordedPresent: number;
  totalRecordedAbsent: number;
  totalRecordedSessions: number;
  overallTermAttendancePercentage: number;
} {
  const orderedMonthsWithRecords = ACADEMIC_MONTHS_ORDER.map((mNum) => monthsMap[mNum]).filter(
    (m): m is MonthlyAttendanceRecord => Boolean(m && m.hasSheetRecords && m.recordedCount > 0)
  );

  let totalRecordedPresent = 0;
  let totalRecordedAbsent = 0;
  let totalRecordedSessions = 0;
  let weightedPoints = 0;

  const chronologicalRecordedSessions: AttendanceSessionItem[] = [];

  for (const monthRec of orderedMonthsWithRecords) {
    totalRecordedPresent += monthRec.presentCount;
    totalRecordedAbsent += monthRec.absentCount;
    totalRecordedSessions += monthRec.recordedCount;
    weightedPoints += monthRec.presentCount + monthRec.excusedCount + monthRec.lateCount * 0.75;

    for (const s of monthRec.sessions) {
      if (s.status !== 'upcoming' && s.status !== 'cancelled') {
        chronologicalRecordedSessions.push(s);
      }
    }
  }

  let consecutivePresentStreak = 0;
  for (let i = chronologicalRecordedSessions.length - 1; i >= 0; i--) {
    const st = chronologicalRecordedSessions[i].status;
    if (st === 'present' || st === 'excused') {
      consecutivePresentStreak += 1;
    } else {
      break;
    }
  }

  const overallTermAttendancePercentage =
    totalRecordedSessions === 0
      ? 100
      : Math.round((weightedPoints / totalRecordedSessions) * 100);

  return {
    consecutivePresentStreak,
    totalRecordedPresent,
    totalRecordedAbsent,
    totalRecordedSessions,
    overallTermAttendancePercentage,
  };
}

export interface ObservedAttendanceMonthEntry {
  dates: string[];
  statuses: Array<AttendanceSessionStatus | null>;
  sessionColumns?: AttendanceDatabaseSessionColumn[];
  customSessions?: Record<
    string,
    { status: AttendanceSessionStatus; title?: string; detailNote?: string; isExtra?: boolean }
  >;
  sessionNotesByDate?: Record<string, string>;
  lastUpdated?: string;
}

export interface BuildStudentAttendanceParams {
  student: {
    id: string;
    name: string;
    grade: string;
    group?: string;
    rawGroup?: string;
    note?: string;
    scores?: Array<{ title: string; value: string | number }>;
  };
  databaseEntries: AttendanceDatabaseEntry[];
  archiveRows?: string[][];
  priorHistory?: Record<number, ObservedAttendanceMonthEntry>;
  referenceDate?: Date;
}

/**
 * دالة تجميع وبناء سجل الحضور الشهري والتراكمي الموحدة (تجمع قاعدة البيانات + أرشيف الحضور + الأعمدة الإضافية + الملاحظات المؤرخة)
 */
export function buildStudentAttendanceData({
  student,
  databaseEntries,
  archiveRows = [],
  priorHistory = {},
  referenceDate = new Date(),
}: BuildStudentAttendanceParams): {
  attendance: StudentAttendanceData;
  updatedHistory: Record<number, ObservedAttendanceMonthEntry>;
} {
  const todayIso = `${referenceDate.getFullYear()}-${String(
    referenceDate.getMonth() + 1
  ).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;
  const currentMonthNumber = referenceDate.getMonth() + 1;

  const historyCopy: Record<number, ObservedAttendanceMonthEntry> = { ...priorHistory };

  let matchedGroupInAttendanceSheet = '';
  let sheetTodayIso = todayIso;
  let latestDbLastUpdated = '';
  const dbExtraNotes: string[] = [];

  const targetGradeNorm = normalizeAttendanceArabicText(student.grade);
  const matchingDbEntries = (databaseEntries || []).filter((entry) => {
    if (!isMatchingAttendanceStudentCode(entry.studentCode, student.id)) return false;
    if (!entry.grade || !targetGradeNorm) return true;
    return normalizeAttendanceArabicText(entry.grade) === targetGradeNorm;
  });

  for (const dbEntry of matchingDbEntries) {
    const existing = historyCopy[dbEntry.monthNumber];
    historyCopy[dbEntry.monthNumber] = {
      dates: existing?.dates || [],
      statuses: dbEntry.statuses,
      sessionColumns: dbEntry.sessionColumns,
      customSessions: existing?.customSessions,
      sessionNotesByDate: existing?.sessionNotesByDate,
      lastUpdated: dbEntry.lastUpdated || existing?.lastUpdated || '',
    };
    if (dbEntry.lastUpdated) {
      latestDbLastUpdated = dbEntry.lastUpdated;
    }
    if (dbEntry.extraNote) {
      dbExtraNotes.push(dbEntry.extraNote);
    }
  }

  if (archiveRows.length > 0) {
    const parsedArchive = parseAttendanceArchiveRows(archiveRows, referenceDate);
    if (parsedArchive.sheetTodayIso && parsedArchive.sheetTodayIso > sheetTodayIso) {
      sheetTodayIso = parsedArchive.sheetTodayIso;
    }

    const effectiveSheetMonth =
      parsedArchive.activeSheetMonth ||
      (parsedArchive.parsedIsoDates[0]
        ? Number(parsedArchive.parsedIsoDates[0].slice(5, 7))
        : currentMonthNumber);

    const matchedArchiveRow = parsedArchive.rows.find((row) =>
      isMatchingAttendanceStudentCode(row.studentCode, student.id)
    );

    if (matchedArchiveRow) {
      if (matchedArchiveRow.group) {
        matchedGroupInAttendanceSheet = matchedArchiveRow.group;
      }

      const hasAnyExplicitMark = matchedArchiveRow.statuses.some(
        (st) => st !== null && st !== 'upcoming'
      );

      if (hasAnyExplicitMark || parsedArchive.parsedIsoDates.length > 0) {
        const existing = historyCopy[effectiveSheetMonth];
        // دمج أعمدة الأرشيف مع أعمدة قاعدة البيانات مع الحفاظ على أي حصة إضافية أو تاريخ صريح
        const archiveCols: AttendanceDatabaseSessionColumn[] = matchedArchiveRow.statuses.map(
          (st, idx) => ({
            headerTitle:
              parsedArchive.sessionHeaders?.[idx] ||
              existing?.sessionColumns?.[idx]?.headerTitle ||
              `الحصة ${idx + 1}`,
            parsedIsoDate:
              parsedArchive.columnIsoDates?.[idx] ||
              existing?.sessionColumns?.[idx]?.parsedIsoDate ||
              null,
            isExtra:
              parsedArchive.sessionIsExtra?.[idx] ??
              existing?.sessionColumns?.[idx]?.isExtra ??
              idx >= 8,
            status: st ?? existing?.sessionColumns?.[idx]?.status ?? null,
          })
        );
        // حفظ أي أعمدة إضافية موجودة في قاعدة البيانات ولم تظهر بعد في جدول الأرشيف
        if (existing?.sessionColumns && existing.sessionColumns.length > archiveCols.length) {
          for (let i = archiveCols.length; i < existing.sessionColumns.length; i++) {
            archiveCols.push(existing.sessionColumns[i]);
          }
        }

        historyCopy[effectiveSheetMonth] = {
          dates: parsedArchive.parsedIsoDates,
          statuses: archiveCols.map((c) => c.status),
          sessionColumns: archiveCols,
          customSessions: existing?.customSessions,
          sessionNotesByDate: existing?.sessionNotesByDate,
          lastUpdated: existing?.lastUpdated || '',
        };
      }
    } else if (parsedArchive.parsedIsoDates.length > 0) {
      // لا نستخدم تواريخ تبويب الأرشيف لطالب غير موجود به إلا إذا تطابقت أيام الأسبوع مع جدول الطالب المتوقع
      const expectedSched = resolveStudentWeeklySchedule(
        student.grade,
        student.rawGroup || student.group || ''
      );
      const archiveWeekdays = new Set(
        parsedArchive.parsedIsoDates
          .slice(0, 8)
          .map((iso) => {
            const [y, m, d] = iso.split('-').map(Number);
            return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
          })
      );
      const matchesStudentWeekdays = expectedSched.daysOfWeek.every((dw) =>
        archiveWeekdays.has(dw)
      );
      const existing = historyCopy[effectiveSheetMonth];
      if (
        matchesStudentWeekdays &&
        existing &&
        (!existing.dates || existing.dates.length === 0)
      ) {
        existing.dates = parsedArchive.parsedIsoDates;
      }
    }
  }

  let gradeSheetAttendancePct: number | null = null;
  for (const scoreItem of student.scores || []) {
    const rawValStr = String(scoreItem.value ?? '');
    const titleNorm = normalizeAttendanceArabicText(scoreItem.title);
    if (titleNorm.includes('نسبه الحضور') || titleNorm === 'الحضور') {
      const numStr = normalizeAttendanceDigits(rawValStr).replace('%', '').trim();
      const pctNum = Number(numStr);
      if (Number.isFinite(pctNum) && pctNum > 0 && pctNum <= 100) {
        gradeSheetAttendancePct = pctNum;
      }
    }
  }

  const allNoteTexts = [student.note || '', ...dbExtraNotes];
  for (const scoreItem of student.scores || []) {
    const titleNorm = normalizeAttendanceArabicText(scoreItem.title);
    if (titleNorm.includes('ملاحظ')) {
      allNoteTexts.push(String(scoreItem.value || ''));
    }
  }

  const extractedEvents = extractAttendanceEventsFromNotes(
    allNoteTexts,
    student.scores || [],
    sheetTodayIso
  );

  for (const evt of extractedEvents) {
    if (!historyCopy[evt.monthNumber]) {
      historyCopy[evt.monthNumber] = { dates: [], statuses: [] };
    }
    const monthBucket = historyCopy[evt.monthNumber];
    if (evt.detailNote) {
      if (!monthBucket.sessionNotesByDate) monthBucket.sessionNotesByDate = {};
      monthBucket.sessionNotesByDate[evt.isoDate] = evt.detailNote;
    }
    if (evt.status && evt.status !== 'upcoming') {
      if (!monthBucket.customSessions) monthBucket.customSessions = {};
      const existingCustom = monthBucket.customSessions[evt.isoDate];
      monthBucket.customSessions[evt.isoDate] = {
        status: evt.status,
        title: evt.title || existingCustom?.title,
        detailNote: evt.detailNote || existingCustom?.detailNote,
        isExtra: evt.isExtra,
      };
    }
  }

  const effectiveGroupForSchedule =
    matchedGroupInAttendanceSheet || student.rawGroup || student.group || '';
  const weeklySchedule = resolveStudentWeeklySchedule(student.grade, effectiveGroupForSchedule);

  const monthsMap: Record<number, MonthlyAttendanceRecord> = {};

  for (const mNum of ACADEMIC_MONTHS_ORDER) {
    const year = getAcademicYearForMonth(mNum, sheetTodayIso);
    const cachedMonth = historyCopy[mNum];

    const regularDatesFromCache = (cachedMonth?.dates || [])
      .filter((d) => Number(d.slice(5, 7)) === mNum)
      .slice(0, 8);

    const scheduledDates =
      regularDatesFromCache.length === 8
        ? regularDatesFromCache
        : buildMonthScheduledDates(year, mNum, weeklySchedule.daysOfWeek);

    const sessions: AttendanceSessionItem[] = [];
    const customMap = { ...(cachedMonth?.customSessions || {}) };
    const notesByDate = { ...(cachedMonth?.sessionNotesByDate || {}) };

    const regularStatuses = (cachedMonth?.statuses || []).slice(0, scheduledDates.length);
    const hasRegularStatuses = regularStatuses.some((st) => st !== null && st !== 'upcoming');

    const extraColumns = (cachedMonth?.sessionColumns || []).filter(
      (col, idx) => (col.isExtra || idx >= scheduledDates.length) && col.status && col.status !== 'upcoming'
    );
    const hasExtraColumnStatuses = extraColumns.length > 0;
    const hasCustomMonthSessions = Object.keys(customMap).length > 0;
    const hasExplicitSheetStatuses =
      hasRegularStatuses || hasExtraColumnStatuses || hasCustomMonthSessions;

    const pastIndices: number[] = [];
    scheduledDates.forEach((dIso, idx) => {
      if (dIso <= sheetTodayIso) {
        pastIndices.push(idx);
      }
    });

    let impliedAbsentCountForCurrentMonth = 0;
    if (
      !hasExplicitSheetStatuses &&
      mNum === currentMonthNumber &&
      gradeSheetAttendancePct !== null &&
      gradeSheetAttendancePct < 100 &&
      pastIndices.length > 0
    ) {
      impliedAbsentCountForCurrentMonth = Math.max(
        1,
        Math.round(pastIndices.length * ((100 - gradeSheetAttendancePct) / 100))
      );
    }

    const handledExtraDates = new Set<string>();

    scheduledDates.forEach((isoDate, idx) => {
      const rawCellStatus = cachedMonth?.statuses?.[idx] ?? null;
      const explicitUpcomingInSheet = rawCellStatus === 'upcoming';
      const sheetCellStatus =
        rawCellStatus && rawCellStatus !== 'upcoming' ? rawCellStatus : null;
      const customOnSameDate = customMap[isoDate];
      const explicitStatus = sheetCellStatus || customOnSameDate?.status || null;
      const detailNote = notesByDate[isoDate] || customOnSameDate?.detailNote || '';

      delete customMap[isoDate];
      if (sheetCellStatus) handledExtraDates.add(isoDate);

      let finalStatus: AttendanceSessionStatus;
      let isExplicit = false;

      if (explicitStatus) {
        finalStatus = explicitStatus;
        isExplicit = true;
      } else if (explicitUpcomingInSheet) {
        finalStatus = 'upcoming';
      } else if (isoDate > sheetTodayIso) {
        finalStatus = 'upcoming';
      } else if (impliedAbsentCountForCurrentMonth > 0) {
        if (idx >= pastIndices.length - impliedAbsentCountForCurrentMonth) {
          finalStatus = 'absent';
        } else {
          finalStatus = 'present';
        }
      } else if (hasRegularStatuses) {
        finalStatus = 'present';
      } else {
        finalStatus = 'upcoming';
      }

      const { dayNameAr, shortDate } = formatIsoDateDetails(isoDate);
      const { statusLabelAr: rawStatusLabel, fullSentenceAr } = buildAttendanceStatusPresentation(
        finalStatus,
        dayNameAr,
        shortDate
      );
      const statusLabelAr =
        finalStatus === 'upcoming' &&
        isoDate <= sheetTodayIso &&
        (explicitUpcomingInSheet || !hasExplicitSheetStatuses)
          ? 'غير مسجل بعد'
          : rawStatusLabel;

      sessions.push({
        sessionIndex: idx + 1,
        sessionTitle: `الحصة ${idx + 1}`,
        isoDate,
        dayNameAr,
        shortDate,
        status: finalStatus,
        statusLabelAr,
        fullSentenceAr,
        isExplicitFromSheet: isExplicit,
        ...(detailNote ? { detailNote } : {}),
      });
    });

    // إضافة أي حصة إضافية أو عمود إضافي مسجل لهذا الشهر في الشيت
    extraColumns.forEach((col) => {
      if (!col.status || col.status === 'upcoming') return;

      let resolvedIso = col.parsedIsoDate;
      if (!resolvedIso) {
        // ربط بتاريخ حصة إضافية مذكور بالملاحظة في نفس الشهر إن وجد، وإلا استخدام تاريخ آخر تحديث أو آخر تاريخ
        const matchedNoteExtraIso = Object.keys(customMap).find((iso) => customMap[iso]?.isExtra);
        if (matchedNoteExtraIso) {
          resolvedIso = matchedNoteExtraIso;
        } else if (cachedMonth?.lastUpdated) {
          const luIso = parseFlexibleAttendanceDateToIso(cachedMonth.lastUpdated, mNum, year);
          if (luIso && Number(luIso.slice(5, 7)) === mNum) {
            resolvedIso = luIso;
          }
        }
        if (!resolvedIso) {
          resolvedIso =
            sheetTodayIso && Number(sheetTodayIso.slice(5, 7)) === mNum
              ? sheetTodayIso
              : `${year}-${String(mNum).padStart(2, '0')}-${String(
                  new Date(Date.UTC(year, mNum, 0)).getUTCDate()
                ).padStart(2, '0')}`;
        }
      }

      const customOnDate = customMap[resolvedIso];
      const detailNote = notesByDate[resolvedIso] || customOnDate?.detailNote || '';
      delete customMap[resolvedIso];

      const existingSession = sessions.find((s) => s.isoDate === resolvedIso);
      const { dayNameAr, shortDate } = formatIsoDateDetails(resolvedIso);
      const finalStatus = col.status;
      const { statusLabelAr, fullSentenceAr } = buildAttendanceStatusPresentation(
        finalStatus,
        dayNameAr,
        shortDate
      );

      if (existingSession) {
        existingSession.status = finalStatus;
        existingSession.statusLabelAr = statusLabelAr;
        existingSession.fullSentenceAr = fullSentenceAr;
        existingSession.isExplicitFromSheet = true;
        if (col.isExtra) existingSession.isExtra = true;
        if (col.headerTitle) existingSession.sessionTitle = col.headerTitle;
        if (detailNote) existingSession.detailNote = detailNote;
      } else {
        sessions.push({
          sessionIndex: sessions.length + 1,
          sessionTitle: col.headerTitle || 'حصة إضافية',
          isoDate: resolvedIso,
          dayNameAr,
          shortDate,
          status: finalStatus,
          statusLabelAr,
          fullSentenceAr,
          isExplicitFromSheet: true,
          isExtra: true,
          ...(detailNote ? { detailNote } : {}),
        });
      }
      handledExtraDates.add(resolvedIso);
    });

    // إضافة أي حصة إضافية وردت فقط في عمود الملاحظات أو الدرجات ولم يكن لها عمود بجدول قاعدة البيانات
    for (const [extraIso, customInfo] of Object.entries(customMap)) {
      if (handledExtraDates.has(extraIso)) continue;
      const { dayNameAr, shortDate } = formatIsoDateDetails(extraIso);
      const { statusLabelAr, fullSentenceAr } = buildAttendanceStatusPresentation(
        customInfo.status,
        dayNameAr,
        shortDate
      );
      const detailNote = notesByDate[extraIso] || customInfo.detailNote || '';
      sessions.push({
        sessionIndex: sessions.length + 1,
        sessionTitle: customInfo.title || 'حصة إضافية',
        isoDate: extraIso,
        dayNameAr,
        shortDate,
        status: customInfo.status,
        statusLabelAr,
        fullSentenceAr,
        isExplicitFromSheet: true,
        isExtra: customInfo.isExtra ?? true,
        ...(detailNote ? { detailNote } : {}),
      });
    }

    sessions.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
    let regularSeq = 0;
    sessions.forEach((s, idx) => {
      s.sessionIndex = idx + 1;
      if (!s.isExtra) {
        regularSeq += 1;
        s.sessionTitle = `الحصة ${regularSeq}`;
      }
    });

    const presentCount = sessions.filter((s) => s.status === 'present').length;
    const absentCount = sessions.filter((s) => s.status === 'absent').length;
    const lateCount = sessions.filter((s) => s.status === 'late').length;
    const excusedCount = sessions.filter((s) => s.status === 'excused').length;
    const cancelledCount = sessions.filter((s) => s.status === 'cancelled').length;
    const upcomingCount = sessions.filter((s) => s.status === 'upcoming').length;
    const recordedCount = presentCount + absentCount + lateCount + excusedCount;

    const attendancePercentage =
      recordedCount === 0
        ? 100
        : Math.round(((presentCount + excusedCount + lateCount * 0.75) / recordedCount) * 100);

    const commitmentBadge =
      recordedCount === 0
        ? cancelledCount > 0
          ? 'حصة ملغاة في هذا الشهر'
          : 'لم تبدأ حصص الشهر بعد'
        : attendancePercentage >= 95
          ? 'التزام مثالي بالحضور'
          : attendancePercentage >= 85
            ? 'حضور منتظم ومتميز'
            : attendancePercentage >= 75
              ? 'حضور مقبول'
              : 'يحتاج الانتظام في الحضور';

    const monthNameAr = ARABIC_MONTH_NAMES[mNum] || `شهر ${mNum}`;
    monthsMap[mNum] = {
      monthNumber: mNum,
      monthNameAr,
      monthDisplayTitle: `شهر ${mNum} (${monthNameAr})`,
      year,
      sessions,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      cancelledCount,
      upcomingCount,
      recordedCount,
      attendancePercentage,
      commitmentBadge,
      hasSheetRecords: hasExplicitSheetStatuses,
      lastUpdated: cachedMonth?.lastUpdated || '',
    };
  }

  const insights = computeAttendanceTermInsights(monthsMap);
  const activeMonthRef = ACADEMIC_MONTHS_ORDER.includes(currentMonthNumber)
    ? currentMonthNumber
    : 11;
  const normGroupText = normalizeAttendanceArabicText(effectiveGroupForSchedule);
  const groupHasExplicitDays =
    normGroupText.includes('احد') ||
    normGroupText.includes('اربعاء') ||
    normGroupText.includes('اثنين') ||
    normGroupText.includes('خميس') ||
    normGroupText.includes('سبت') ||
    normGroupText.includes('ثلاثاء');

  const derivedFromSheetDates = groupHasExplicitDays
    ? null
    : deriveScheduleDaysLabelFromIsoDates(
        (monthsMap[activeMonthRef]?.sessions || [])
          .filter((s) => !s.isExtra)
          .map((s) => s.isoDate)
      );

  return {
    attendance: {
      studentId: student.id,
      studentName: student.name,
      grade: student.grade,
      scheduleDaysLabel: derivedFromSheetDates || weeklySchedule.label,
      currentMonthNumber: activeMonthRef,
      availableMonths: ACADEMIC_MONTHS_ORDER,
      months: monthsMap,
      consecutivePresentStreak: insights.consecutivePresentStreak,
      totalRecordedPresent: insights.totalRecordedPresent,
      totalRecordedAbsent: insights.totalRecordedAbsent,
      totalRecordedSessions: insights.totalRecordedSessions,
      overallTermAttendancePercentage: insights.overallTermAttendancePercentage,
      lastUpdatedDate: latestDbLastUpdated,
    },
    updatedHistory: historyCopy,
  };
}
