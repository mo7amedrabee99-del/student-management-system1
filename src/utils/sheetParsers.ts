import type { StudentRecord } from '../data/mockDatabase.ts';
import type { StageId } from './grading.ts';
import {
  normalizeSecurityDigits,
  redactHonorRollStudents,
  sanitizeExternalUrl,
  sanitizeText,
} from './security.ts';

export interface ScheduleSession {
  groupLabel: string;
  days: string;
  time: string;
  statusNote?: string;
  extraFields?: Array<{ title: string; value: string }>;
}

export interface GradeScheduleGroup {
  gradeTitle: string;
  sessions: ScheduleSession[];
}

export type StageSchedulesMap = Record<StageId, GradeScheduleGroup[]>;

export const DEFAULT_STAGE_SCHEDULES: StageSchedulesMap = {
  primary: [
    {
      gradeTitle: 'الصف الرابع الابتدائي',
      sessions: [
        {
          groupLabel: 'المجموعة الأولى',
          days: 'السبت والثلاثاء',
          time: 'الساعة 6:00 مساءً',
          statusNote: 'متاح الحجز',
        },
        {
          groupLabel: 'المجموعة الثانية',
          days: 'الأحد والأربعاء',
          time: 'الساعة 3:00 عصراً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
    {
      gradeTitle: 'الصف الخامس الابتدائي',
      sessions: [
        {
          groupLabel: 'المجموعة الأساسية',
          days: 'السبت والثلاثاء',
          time: 'الساعة 5:00 مساءً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
    {
      gradeTitle: 'الصف السادس الابتدائي',
      sessions: [
        {
          groupLabel: 'المجموعة الأساسية',
          days: 'الإثنين والخميس',
          time: 'الساعة 5:00 مساءً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
  ],
  prep: [
    {
      gradeTitle: 'الصف الأول الإعدادي',
      sessions: [
        {
          groupLabel: 'المجموعة الأولى',
          days: 'السبت والثلاثاء',
          time: 'الساعة 4:00 عصراً',
          statusNote: 'متاح الحجز',
        },
        {
          groupLabel: 'المجموعة الثانية',
          days: 'الإثنين والخميس',
          time: 'الساعة 4:00 عصراً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
    {
      gradeTitle: 'الصف الثاني الإعدادي',
      sessions: [
        {
          groupLabel: 'المجموعة الأولى',
          days: 'السبت والثلاثاء',
          time: 'الساعة 3:00 عصراً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
    {
      gradeTitle: 'الصف الثالث الإعدادي',
      sessions: [
        {
          groupLabel: 'المجموعة الأساسية',
          days: 'السبت والثلاثاء',
          time: 'الساعة 2:00 ظهراً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
  ],
  secondary: [
    {
      gradeTitle: 'الصف الأول الثانوي',
      sessions: [
        {
          groupLabel: 'المجموعة الأساسية',
          days: 'الإثنين والخميس',
          time: 'الساعة 3:00 عصراً',
          statusNote: 'متاح الحجز',
        },
      ],
    },
  ],
};

export interface UrgentAnnouncementItem {
  id: string;
  text: string;
  targetGrade: string;
  date: string;
  status: string;
}

export interface HonorRollStudent {
  rank: number;
  rankLabel: string;
  studentCode: string;
  studentName: string;
  grade: string;
  group: string;
  examRate: string;
  homeworkRate: string;
  attendanceRate: string;
  overallRate: string;
  overallNumeric: number;
  extraFields?: Array<{ title: string; value: string }>;
}

export interface HonorRollData {
  sheetTitle: string;
  topLimitLabel: string;
  minThresholdLabel: string;
  honoredCountLabel: string;
  students: HonorRollStudent[];
}

export interface FormattedBoardImage {
  originalUrl: string;
  viewUrl: string;
  fallbackViewUrl: string;
  downloadUrl: string;
  fileId: string | null;
}

export interface BoardExtraField {
  title: string;
  value: string;
}

export interface BoardLessonItem {
  id: string;
  rowNumber: number;
  grade: string;
  rawGrade: string;
  dateLabel: string;
  sessionAndBranch: string;
  lessonTitle: string;
  rawImageUrls: string[];
  images: FormattedBoardImage[];
  homeworkAndNotes: string;
  extraFields: BoardExtraField[];
  branchCategory: 'جبر' | 'هندسة' | 'حساب مثلثات' | 'حساب' | 'عام';
  isLatest?: boolean;
}

const INITIAL_COMBINED_SCHEDULE_STRINGS = new Set<string>([
  'السبت والثلاثاء الساعة 6:00 مساءً',
  'الأحد والأربعاء الساعة 3:00 عصراً',
  'السبت والثلاثاء الساعة 5:00 مساءً',
  'الإثنين والخميس الساعة 5:00 مساءً',
  'السبت والثلاثاء الساعة 4:00 عصراً',
  'الإثنين والخميس الساعة 4:00 عصراً',
  'السبت والثلاثاء الساعة 3:00 عصراً',
  'السبت والثلاثاء الساعة 2:00 ظهراً',
  'الإثنين والخميس الساعة 3:00 عصراً',
]);

export function normalizeSheetArabicText(input: string): string {
  return sanitizeText(input, 500)
    .replace(/^الصف\s+/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isStudentGradeTabName(tabName: string): boolean {
  const norm = normalizeSheetArabicText(tabName);
  if (!norm) return false;
  if (
    norm.includes('اعلان') ||
    norm.includes('تنبيه') ||
    norm.includes('شريط') ||
    norm.includes('عاجل') ||
    norm.includes('شرف') ||
    norm.includes('اوائل') ||
    norm.includes('تكريم') ||
    norm.includes('متفوق') ||
    norm.includes('حضور') ||
    norm.includes('غياب') ||
    norm.includes('سجل') ||
    norm.includes('ارشيف') ||
    norm.includes('دفع') ||
    norm.includes('مصاريف') ||
    norm.includes('سداد') ||
    norm.includes('قاعده') ||
    norm.includes('جدول') ||
    norm.includes('مواعيد') ||
    norm.includes('سبور') ||
    norm.includes('اعدادات') ||
    norm.includes('ارشادات')
  ) {
    return false;
  }
  return (
    norm.includes('ابتدا') ||
    norm.includes('اعداد') ||
    norm.includes('ثانو') ||
    norm.includes('صف')
  );
}

export function parseCsvToRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const nextCh = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && nextCh === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\r' && nextCh === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

export function parseGvizResponse(text: string, fallbackLabels: string[] = []): string[][] {
  const jsonStart = text.indexOf('{');
  const jsonEnd = text.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error('Invalid gviz response');
  }
  const jsonStr = text.substring(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(jsonStr);
  if (parsed.status === 'error') {
    throw new Error('Gviz error status');
  }

  const table = parsed.table;
  if (!table || !Array.isArray(table.rows)) return [];

  const cols: string[] = (table.cols || []).map((col: { label?: string }, idx: number) =>
    String(col?.label || fallbackLabels[idx] || '').trim()
  );

  const resultRows: string[][] = [];
  const hasColumnLabels = cols.some((label) => label !== '');
  if (hasColumnLabels) {
    resultRows.push(cols);
  }

  table.rows.forEach((r: { c?: Array<{ v?: unknown; f?: string } | null> }, rIdx: number) => {
    const cells = (r.c || []).map((cell, cIdx) => {
      if (!cell) {
        if (rIdx === 0 && !hasColumnLabels && fallbackLabels[cIdx]) {
          return fallbackLabels[cIdx];
        }
        return '';
      }
      if (cell.f !== undefined && cell.f !== null) return String(cell.f).trim();
      if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
      return '';
    });
    resultRows.push(cells);
  });

  return resultRows;
}

export function isMatchingStudentCode(rowCodeRaw: string, targetCodeRaw: string): boolean {
  const cleanRow = normalizeSecurityDigits(rowCodeRaw);
  const cleanTarget = normalizeSecurityDigits(targetCodeRaw);
  if (!cleanRow || !cleanTarget) return false;
  if (cleanRow === cleanTarget) return true;

  if (/^\d+$/.test(cleanRow) && /^\d+$/.test(cleanTarget)) {
    return cleanRow.replace(/^0+/, '') === cleanTarget.replace(/^0+/, '');
  }
  return false;
}

const AUTO_FILLED_DEFAULT_GROUPS = new Set<string>(
  [
    '-',
    '—',
    'غير محدد',
    'غير مسجل',
    'بدون مجموعة',
    'لا يوجد',
    'مجموعة السبت والثلاثاء - 6 مساءً',
    'مجموعة الأحد والأربعاء - 3 عصراً',
    'مجموعة السبت والثلاثاء - 5 مساءً',
    'مجموعة الاثنين والخميس - 5 مساءً',
    'مجموعة الإثنين والخميس - 5 مساءً',
    'مجموعة السبت والثلاثاء - 4 عصراً',
    'مجموعة الاثنين والخميس - 4 عصراً',
    'مجموعة الإثنين والخميس - 4 عصراً',
    'مجموعة السبت والثلاثاء - 3 عصراً',
    'مجموعة السبت والثلاثاء - 2 ظهراً',
    'مجموعة الاثنين والخميس - 3 عصراً',
    'مجموعة الإثنين والخميس - 3 عصراً',
    'مجموعة السبت والثلاثاء - 8 مساءً',
  ].map((g) => normalizeSheetArabicText(g))
);

export function cleanRecordedGroup(rawGroup: string): string {
  const trimmed = sanitizeText(rawGroup, 200);
  if (!trimmed) return '';
  const norm = normalizeSheetArabicText(trimmed);
  if (!norm || AUTO_FILLED_DEFAULT_GROUPS.has(norm)) {
    return '';
  }
  return trimmed;
}

export function parseStudentFromRows(
  rows: string[][],
  gradeName: string,
  studentCode: string
): StudentRecord | null {
  if (!rows || rows.length < 2) return null;
  const headers = (rows[0] || []).map((h) => sanitizeText(h, 120));

  let maxColsInSheet = headers.length;
  for (const r of rows) {
    if (r && r.length > maxColsInSheet) {
      maxColsInSheet = r.length;
    }
  }

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const rowId = sanitizeText(row[0], 64);
    if (isMatchingStudentCode(rowId, studentCode)) {
      const scores: { title: string; value: string }[] = [];

      for (let c = 4; c < Math.min(maxColsInSheet, 120); c++) {
        const colTitle = headers[c] || `تقييم (${c - 3})`;
        const cellVal =
          row[c] !== undefined && row[c] !== null ? sanitizeText(row[c], 240) : '';

        if (cellVal !== '' && cellVal !== '-') {
          scores.push({
            title: colTitle,
            value: cellVal,
          });
        }
      }

      return {
        id: rowId || normalizeSecurityDigits(studentCode),
        name: sanitizeText(row[1], 200),
        group: cleanRecordedGroup(String(row[2] || '')),
        rawGroup: sanitizeText(row[2], 200),
        note: sanitizeText(row[3], 1500),
        grade: sanitizeText(gradeName, 120),
        scores,
      };
    }
  }

  return null;
}

function resolveScheduleStageId(stageText: string, gradeText: string): StageId | null {
  const combined = `${normalizeSheetArabicText(stageText)} ${normalizeSheetArabicText(gradeText)}`;
  if (combined.includes('ابتدا')) return 'primary';
  if (combined.includes('اعداد')) return 'prep';
  if (combined.includes('ثانو')) return 'secondary';
  return null;
}

export function parseSchedulesFromRows(rows: string[][]): StageSchedulesMap | null {
  if (!rows || rows.length === 0) return null;

  const headers = (rows[0] || []).map((c) => sanitizeText(c, 120));
  const firstRowJoined = headers.join(' ');
  const hasHeaderRow =
    firstRowJoined.includes('المرحلة') ||
    firstRowJoined.includes('الصف') ||
    firstRowJoined.includes('المجموعة') ||
    firstRowJoined.includes('الأيام');

  const startIndex = hasHeaderRow ? 1 : 0;
  const result: StageSchedulesMap = {
    primary: [],
    prep: [],
    secondary: [],
  };

  let lastStageId: StageId | null = null;
  let lastGradeTitle = '';
  let parsedCount = 0;

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const stageRaw = sanitizeText(row[0], 100);
    const gradeRaw = sanitizeText(row[1], 120);
    const groupLabelRaw = sanitizeText(row[2], 120);
    const daysRaw = sanitizeText(row[3], 160);
    const timeRaw = sanitizeText(row[4], 120);
    const fullTextRaw = sanitizeText(row[5], 240);
    const statusNoteRaw = sanitizeText(row[6], 240);

    if (!stageRaw && !gradeRaw && !daysRaw && !timeRaw && !fullTextRaw) {
      continue;
    }

    const detectedStage: StageId | null =
      resolveScheduleStageId(stageRaw, gradeRaw) || lastStageId;
    if (!detectedStage) continue;
    lastStageId = detectedStage;

    const rawGradeTitle = gradeRaw || lastGradeTitle;
    if (!rawGradeTitle) continue;
    lastGradeTitle = rawGradeTitle;

    const formattedGradeTitle = rawGradeTitle.startsWith('الصف')
      ? rawGradeTitle
      : `الصف ${rawGradeTitle}`;

    let finalDays = daysRaw;
    let finalTime = timeRaw;
    const combinedDE = `${daysRaw} ${timeRaw}`.trim();

    if (!finalDays && !finalTime && fullTextRaw) {
      const hourIndex = fullTextRaw.indexOf('الساعة');
      if (hourIndex > 0) {
        finalDays = fullTextRaw.slice(0, hourIndex).trim();
        finalTime = fullTextRaw.slice(hourIndex).trim();
      } else {
        finalDays = fullTextRaw;
      }
    } else if (
      fullTextRaw &&
      fullTextRaw !== combinedDE &&
      INITIAL_COMBINED_SCHEDULE_STRINGS.has(combinedDE) &&
      !INITIAL_COMBINED_SCHEDULE_STRINGS.has(fullTextRaw)
    ) {
      const hourIndex = fullTextRaw.indexOf('الساعة');
      if (hourIndex > 0) {
        finalDays = fullTextRaw.slice(0, hourIndex).trim();
        finalTime = fullTextRaw.slice(hourIndex).trim();
      } else {
        finalDays = fullTextRaw;
        finalTime = '';
      }
    }

    if (!finalDays && !finalTime) continue;

    const extraFields: Array<{ title: string; value: string }> = [];
    const maxCols = Math.min(Math.max(headers.length, row.length), 20);
    for (let c = 7; c < maxCols; c++) {
      const extraCell = sanitizeText(row[c], 240);
      if (extraCell) {
        const colHeader = hasHeaderRow && headers[c] ? headers[c] : `خانة إضافية (${c - 6})`;
        extraFields.push({ title: colHeader, value: extraCell });
      }
    }

    const stageGroups = result[detectedStage];
    let gradeGroup = stageGroups.find((g) => g.gradeTitle === formattedGradeTitle);
    if (!gradeGroup) {
      gradeGroup = {
        gradeTitle: formattedGradeTitle,
        sessions: [],
      };
      stageGroups.push(gradeGroup);
    }

    gradeGroup.sessions.push({
      groupLabel: groupLabelRaw,
      days: finalDays || fullTextRaw,
      time: finalTime,
      statusNote: statusNoteRaw || undefined,
      extraFields: extraFields.length > 0 ? extraFields : undefined,
    });

    parsedCount++;
  }

  return parsedCount > 0 ? result : null;
}

function isAnnouncementStatusDisabled(rawStatus: string): boolean {
  const norm = normalizeSheetArabicText(rawStatus).toLowerCase();
  if (!norm) return false;
  const disabledKeywords = [
    'متوقف',
    'توقف',
    'مغلق',
    'مخفي',
    'اخفاء',
    'غير مفعل',
    'غير نشط',
    'ايقاف',
    'ملغي',
    'انتهي',
    'لا',
    'false',
    'off',
    'stop',
    'hide',
    'disabled',
    'inactive',
    '0',
  ];
  return disabledKeywords.some((kw) => norm === kw || norm.includes(kw));
}

function isInstructionCellText(text: string): boolean {
  const norm = normalizeSheetArabicText(text);
  return (
    norm.includes('عدل النص في الخليه') ||
    norm.includes('ارشادات الاستخدام') ||
    norm.includes('لاخفاء الشريط')
  );
}

export function parseAnnouncementsFromRows(rows: string[][]): UrgentAnnouncementItem[] {
  if (!rows || rows.length === 0) return [];

  const nonEmptyRows = rows
    .map((r) => r.map((c) => sanitizeText(c, 500)))
    .filter((r) => r.some((c) => c !== ''));

  if (nonEmptyRows.length === 0) return [];

  const firstRow = nonEmptyRows[0];
  const firstRowNorm = firstRow.map((c) => normalizeSheetArabicText(c));

  const looksLikeHeader = firstRowNorm.some(
    (c) =>
      c.includes('الحاله') ||
      c.includes('نص الاعلان') ||
      c.includes('الاعلان العاجل') ||
      c.includes('الصف المستهدف') ||
      c.includes('تاريخ النشر') ||
      c.includes('ارشادات')
  );

  let statusIdx = 0;
  let textIdx = 1;
  let gradeIdx = 2;
  let dateIdx = 3;
  let startRow = 0;

  if (looksLikeHeader) {
    startRow = 1;
    const foundStatus = firstRowNorm.findIndex(
      (c) => c.includes('الحاله') || c === 'حاله' || c.includes('تفعيل')
    );
    const foundText = firstRowNorm.findIndex(
      (c) =>
        c.includes('نص') ||
        c.includes('اعلان') ||
        c.includes('تنبيه') ||
        c.includes('رساله') ||
        c.includes('الخبر')
    );
    const foundGrade = firstRowNorm.findIndex(
      (c) => c.includes('الصف') || c.includes('المستهدف') || c.includes('المرحله')
    );
    const foundDate = firstRowNorm.findIndex(
      (c) => c.includes('تاريخ') || c.includes('اليوم') || c.includes('وقت')
    );

    if (foundStatus !== -1) statusIdx = foundStatus;
    if (foundText !== -1) textIdx = foundText;
    if (foundGrade !== -1) gradeIdx = foundGrade;
    if (foundDate !== -1) dateIdx = foundDate;
  }

  const items: UrgentAnnouncementItem[] = [];

  for (let i = startRow; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i];

    if (looksLikeHeader) {
      const rawStatus = row[statusIdx] ?? '';
      let rawText = row[textIdx] ?? '';
      const rawGrade = row[gradeIdx] ?? '';
      const rawDate = row[dateIdx] ?? '';

      if (
        !rawText &&
        rawStatus &&
        rawStatus.length > 12 &&
        !isAnnouncementStatusDisabled(rawStatus) &&
        !isInstructionCellText(rawStatus)
      ) {
        rawText = rawStatus;
      }

      if (!rawText || isInstructionCellText(rawText)) continue;
      if (isAnnouncementStatusDisabled(rawStatus)) continue;

      items.push({
        id: `ann_${i}_${rawText.slice(0, 24)}`,
        text: rawText,
        targetGrade: rawGrade && !isInstructionCellText(rawGrade) ? rawGrade : '',
        date: rawDate && !isInstructionCellText(rawDate) ? rawDate : '',
        status: rawStatus || 'مفعل',
      });
    } else {
      const nonInstructionCells = row.filter((c) => c && !isInstructionCellText(c));
      if (nonInstructionCells.length === 0) continue;

      const firstCell = nonInstructionCells[0];
      if (isAnnouncementStatusDisabled(firstCell)) continue;

      let textCell = '';
      let gradeCell = '';
      let dateCell = '';

      if (nonInstructionCells.length === 1) {
        textCell = firstCell;
      } else {
        const firstNorm = normalizeSheetArabicText(firstCell);
        const firstIsStatusKeyword =
          firstNorm === 'مفعل' ||
          firstNorm === 'نشط' ||
          firstNorm === 'تفعيل' ||
          firstNorm === 'نعم' ||
          firstNorm === '1' ||
          firstNorm.toLowerCase() === 'true';

        if (firstIsStatusKeyword) {
          textCell = nonInstructionCells[1] || '';
          gradeCell = nonInstructionCells[2] || '';
          dateCell = nonInstructionCells[3] || '';
        } else {
          textCell = firstCell;
          gradeCell = nonInstructionCells[1] || '';
          dateCell = nonInstructionCells[2] || '';
        }
      }

      if (!textCell || isAnnouncementStatusDisabled(textCell)) continue;

      items.push({
        id: `ann_raw_${i}_${textCell.slice(0, 24)}`,
        text: textCell,
        targetGrade: gradeCell,
        date: dateCell,
        status: 'مفعل',
      });
    }
  }

  return items;
}

export function cleanPercentageDisplay(raw: string): string {
  const trimmed = sanitizeText(raw, 40);
  if (!trimmed || trimmed === '-') return '';
  const normalized = normalizeSecurityDigits(trimmed).replace(/٫/g, '.');
  if (!normalized.includes('%')) {
    const num = Number(normalized);
    if (!Number.isNaN(num) && num > 0 && num <= 1) {
      return `${(num * 100).toFixed(1).replace(/\.0$/, '')}%`;
    }
  }
  return normalized;
}

export function parseNumericPercentage(raw: string): number {
  const cleaned = cleanPercentageDisplay(raw).replace('%', '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseHonorRollFromRows(rows: string[][]): HonorRollData {
  const defaultData: HonorRollData = {
    sheetTitle: 'لوحة الشرف للمتفوقين',
    topLimitLabel: '',
    minThresholdLabel: '',
    honoredCountLabel: '',
    students: [],
  };

  if (!rows || rows.length === 0) return defaultData;

  const nonEmptyRows = rows
    .map((r) => r.map((c) => sanitizeText(c, 200)))
    .filter((r) => r.some((c) => c !== ''));

  if (nonEmptyRows.length === 0) return defaultData;

  let headerRowIdx = -1;
  let rankIdx = 0;
  let codeIdx = 1;
  let nameIdx = 2;
  let gradeIdx = 3;
  let groupIdx = 4;
  let examIdx = 5;
  let homeworkIdx = 6;
  let attendanceIdx = 7;
  let overallIdx = 8;

  for (let r = 0; r < Math.min(nonEmptyRows.length, 6); r++) {
    const row = nonEmptyRows[r];
    const rowNorm = row.map((c) => normalizeSheetArabicText(c));

    if (
      rowNorm.some(
        (c) =>
          c.includes('لوحه الشرف') ||
          c.includes('حاله اللوحه') ||
          c.includes('عرض افضل') ||
          c.includes('الحد الادني') ||
          c.includes('المكرمون')
      ) &&
      !rowNorm.some((c) => c.includes('اسم الطالب') || c.includes('كود الطالب'))
    ) {
      if (row[0] && normalizeSheetArabicText(row[0]).includes('لوحه الشرف')) {
        defaultData.sheetTitle = row[0].replace(/^🏆\s*/, '').trim();
      }
      for (let c = 0; c < row.length; c++) {
        const cellNorm = rowNorm[c];
        if (cellNorm.includes('حاله اللوحه') && row[c + 1]) {
          if (isAnnouncementStatusDisabled(row[c + 1])) {
            return defaultData;
          }
        } else if (cellNorm.includes('عرض افضل') && row[c + 1]) {
          defaultData.topLimitLabel = normalizeSecurityDigits(row[c + 1]);
        } else if (cellNorm.includes('الحد الادني') && row[c + 1]) {
          defaultData.minThresholdLabel = cleanPercentageDisplay(row[c + 1]);
        } else if (cellNorm.includes('المكرمون')) {
          defaultData.honoredCountLabel = row[c];
        }
      }
      continue;
    }

    const hasStudentNameCol = rowNorm.some(
      (c) => c.includes('اسم الطالب') || c === 'الاسم' || c.includes('الطالب')
    );
    const hasGradeOrCodeCol = rowNorm.some(
      (c) =>
        c.includes('كود') ||
        c.includes('الصف') ||
        c.includes('المركز') ||
        c.includes('المعدل')
    );

    if (hasStudentNameCol && hasGradeOrCodeCol) {
      headerRowIdx = r;
      rowNorm.forEach((col, idx) => {
        if (col.includes('المركز') || col.includes('ترتيب')) rankIdx = idx;
        else if (col.includes('كود')) codeIdx = idx;
        else if (col.includes('اسم') || col === 'الطالب') nameIdx = idx;
        else if (col.includes('الصف') || col.includes('المرحله')) gradeIdx = idx;
        else if (col.includes('المجموعه') || col.includes('مجموعه') || col.includes('ميعاد'))
          groupIdx = idx;
        else if (col.includes('امتحان') || col.includes('اختبار')) examIdx = idx;
        else if (col.includes('واجب') || col.includes('مواظبه')) homeworkIdx = idx;
        else if (col.includes('حضور') || col.includes('غياب')) attendanceIdx = idx;
        else if (col.includes('المعدل') || col.includes('العام') || col.includes('المجموع'))
          overallIdx = idx;
      });
      break;
    }
  }

  const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;
  const headerRow = headerRowIdx !== -1 ? nonEmptyRows[headerRowIdx] : [];
  const knownIndices = new Set([
    rankIdx,
    codeIdx,
    nameIdx,
    gradeIdx,
    groupIdx,
    examIdx,
    homeworkIdx,
    attendanceIdx,
    overallIdx,
  ]);

  const students: HonorRollStudent[] = [];

  for (let i = startRow; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i];
    const rawName = (row[nameIdx] ?? '').trim();
    const rawRank = normalizeSecurityDigits(row[rankIdx] ?? '');

    if (!rawName) continue;
    const nameNorm = normalizeSheetArabicText(rawName);
    if (
      nameNorm === 'اسم الطالب' ||
      nameNorm === 'الاسم' ||
      nameNorm.includes('لوحه الشرف') ||
      nameNorm.includes('لا يوجد')
    ) {
      continue;
    }

    const parsedRank = Number(rawRank.replace(/[^0-9]/g, ''));
    const rank =
      Number.isFinite(parsedRank) && parsedRank > 0 ? parsedRank : students.length + 1;

    const rawGrade = (row[gradeIdx] ?? '').trim();
    const cleanedGroup = cleanRecordedGroup(row[groupIdx] ?? '');
    const examRate = cleanPercentageDisplay(row[examIdx] ?? '');
    const homeworkRate = cleanPercentageDisplay(row[homeworkIdx] ?? '');
    const attendanceRate = cleanPercentageDisplay(row[attendanceIdx] ?? '');
    const overallRate = cleanPercentageDisplay(row[overallIdx] ?? '');
    const overallNumeric = parseNumericPercentage(
      overallRate || examRate || attendanceRate
    );

    const extraFields: Array<{ title: string; value: string }> = [];
    for (let c = 0; c < row.length; c++) {
      if (knownIndices.has(c)) continue;
      const val = (row[c] ?? '').trim();
      const title = (headerRow[c] ?? '').trim();
      if (val && val !== '-' && title) {
        extraFields.push({ title, value: val });
      }
    }

    students.push({
      rank,
      rankLabel: rawRank || String(rank),
      studentCode: '',
      studentName: rawName,
      grade: rawGrade,
      group: cleanedGroup,
      examRate,
      homeworkRate,
      attendanceRate,
      overallRate,
      overallNumeric,
      extraFields: extraFields.length > 0 ? extraFields : undefined,
    });
  }

  defaultData.students = redactHonorRollStudents(students);
  return defaultData;
}

export function formatBoardImageUrl(url: string): FormattedBoardImage {
  const safeUrl = sanitizeExternalUrl(url, 1500);
  if (!safeUrl || safeUrl === '[link removed]') {
    return {
      originalUrl: '',
      viewUrl: '',
      fallbackViewUrl: '',
      downloadUrl: '',
      fileId: null,
    };
  }

  let fileId: string | null = null;
  const fileDMatch = safeUrl.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  const idParamMatch = safeUrl.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  const lh3Match = safeUrl.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/);

  if (fileDMatch && fileDMatch[1]) {
    fileId = fileDMatch[1];
  } else if (idParamMatch && idParamMatch[1]) {
    fileId = idParamMatch[1];
  } else if (lh3Match && lh3Match[1]) {
    fileId = lh3Match[1];
  }

  if (fileId) {
    return {
      originalUrl: safeUrl,
      viewUrl: `https://lh3.googleusercontent.com/d/${fileId}=w1600`,
      fallbackViewUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
      fileId,
    };
  }

  return {
    originalUrl: safeUrl,
    viewUrl: safeUrl,
    fallbackViewUrl: safeUrl,
    downloadUrl: safeUrl,
    fileId: null,
  };
}

export function normalizeBoardGradeName(rawGrade: string): string {
  const clean = sanitizeText(rawGrade, 120)
    .replace(/^الصف\s+/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();

  if (clean.includes('رابع') || clean.includes('4')) return 'الرابع الابتدائي';
  if (clean.includes('خامس') || clean.includes('5')) return 'الخامس الابتدائي';
  if (clean.includes('سادس') || clean.includes('6')) return 'السادس الابتدائي';

  if (clean.includes('اعدادي')) {
    if (clean.includes('اول') || clean.includes('1')) return 'الأول الإعدادي';
    if (clean.includes('ثان') || clean.includes('تان') || clean.includes('2')) {
      return 'الثاني الإعدادي';
    }
    if (clean.includes('ثال') || clean.includes('تال') || clean.includes('3')) {
      return 'الثالث الإعدادي';
    }
  }

  if (clean.includes('ثانوي')) {
    if (clean.includes('اول') || clean.includes('1')) return 'الأول الثانوي';
    if (clean.includes('ثان') || clean.includes('تان') || clean.includes('2')) {
      return 'الثاني الثانوي';
    }
    if (clean.includes('ثال') || clean.includes('تال') || clean.includes('3')) {
      return 'الثالث الثانوي';
    }
  }

  return sanitizeText(rawGrade, 120).replace(/^الصف\s+/, '').trim();
}

export function detectBranchCategory(
  sessionAndBranch: string,
  lessonTitle: string
): 'جبر' | 'هندسة' | 'حساب مثلثات' | 'حساب' | 'عام' {
  const combined = `${sessionAndBranch} ${lessonTitle}`
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه');

  if (combined.includes('مثلثات')) return 'حساب مثلثات';
  if (combined.includes('هندس')) return 'هندسة';
  if (
    combined.includes('جبر') ||
    combined.includes('معادل') ||
    combined.includes('مقادير') ||
    combined.includes('حدود')
  ) {
    return 'جبر';
  }
  if (combined.includes('حساب')) return 'حساب';
  return 'عام';
}

function splitImageUrlsCell(rawLinksCell: string): string[] {
  const trimmed = sanitizeText(rawLinksCell, 3000);
  if (!trimmed || trimmed === '[link removed]') return [];

  const parts = trimmed
    .split(/\s*(?:,|\n|\r)+\s*(?=https?:\/\/)/i)
    .map((u) => sanitizeExternalUrl(u))
    .filter(Boolean);

  return parts;
}

export function parseAllBoardRowsFromSheet(
  rows: string[][],
  fallbackGradeFromTab = ''
): BoardLessonItem[] {
  if (!rows || rows.length === 0) return [];

  const headers = (rows[0] || []).map((c) => sanitizeText(c, 120));
  const firstRowJoined = headers.join(' ');
  const hasHeader =
    firstRowJoined.includes('الصف الدراسي') ||
    firstRowJoined.includes('رقم الحصة') ||
    firstRowJoined.includes('اسم الدرس') ||
    firstRowJoined.includes('رابط صورة');

  const startIndex = hasHeader ? 1 : 0;
  const parsedItems: BoardLessonItem[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const rawGrade = sanitizeText(row[0] || fallbackGradeFromTab, 120);
    const dateLabel = sanitizeText(row[1], 120);
    const sessionAndBranch = sanitizeText(row[2], 160);
    const lessonTitle = sanitizeText(row[3], 240);
    const rawLinksCell = sanitizeText(row[4], 3000);
    const homeworkAndNotes = sanitizeText(row[5], 1200);

    const extraFields: BoardExtraField[] = [];
    const maxCols = Math.min(Math.max(headers.length, row.length), 20);
    for (let c = 6; c < maxCols; c++) {
      const cellVal = sanitizeText(row[c], 600);
      const colHeader = hasHeader && headers[c] ? headers[c] : `خانة إضافية (${c - 5})`;
      if (cellVal !== '') {
        extraFields.push({
          title: colHeader,
          value: cellVal,
        });
      }
    }

    if (!rawGrade && !lessonTitle && !rawLinksCell && !sessionAndBranch && extraFields.length === 0) {
      continue;
    }
    if (rawGrade === 'الصف الدراسي' && lessonTitle === 'اسم الدرس') continue;

    const normalizedGrade = normalizeBoardGradeName(rawGrade || fallbackGradeFromTab);
    const rawUrls = splitImageUrlsCell(rawLinksCell);
    const formattedImages = rawUrls
      .map((u) => formatBoardImageUrl(u))
      .filter((img) => Boolean(img.viewUrl));

    parsedItems.push({
      id: `sheet-row-${i}`,
      rowNumber: i + 1,
      grade: normalizedGrade,
      rawGrade: rawGrade || normalizedGrade,
      dateLabel,
      sessionAndBranch,
      lessonTitle,
      rawImageUrls: rawUrls,
      images: formattedImages,
      homeworkAndNotes,
      extraFields,
      branchCategory: detectBranchCategory(sessionAndBranch, lessonTitle),
    });
  }

  return parsedItems;
}

export function mergeAndRankBoardItems(items: BoardLessonItem[]): BoardLessonItem[] {
  const byKey = new Map<string, BoardLessonItem>();

  for (const item of items) {
    const key = `${item.grade}||${item.sessionAndBranch}||${item.lessonTitle}`.trim();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
    } else {
      const useNew =
        item.images.length > existing.images.length ||
        item.extraFields.length > existing.extraFields.length ||
        Boolean(item.homeworkAndNotes && !existing.homeworkAndNotes);
      if (useNew) {
        byKey.set(key, {
          ...existing,
          ...item,
          images: item.images.length > 0 ? item.images : existing.images,
          rawImageUrls:
            item.rawImageUrls.length > 0 ? item.rawImageUrls : existing.rawImageUrls,
          extraFields:
            item.extraFields.length > 0 ? item.extraFields : existing.extraFields,
        });
      }
    }
  }

  const merged = Array.from(byKey.values()).reverse();
  const seenGrades = new Set<string>();

  merged.forEach((item, idx) => {
    item.id = `board-item-${idx + 1}`;
    if (!seenGrades.has(item.grade)) {
      item.isLatest = true;
      seenGrades.add(item.grade);
    } else {
      item.isLatest = false;
    }
  });

  return merged;
}
