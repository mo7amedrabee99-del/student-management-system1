import crypto from 'node:crypto';
import type { StudentRecord } from '../src/data/mockDatabase.ts';
import {
  type AttendanceDatabaseEntry,
  type ObservedAttendanceMonthEntry,
  type StudentAttendanceData,
  buildStudentAttendanceData,
  parseAttendanceDatabaseRows,
} from '../src/utils/attendance.ts';
import {
  type StudentPaymentRecord,
  type StudentPaymentSummary,
  buildStudentPaymentSummary,
  parsePaymentDashboardRows,
  parsePaymentDatabaseRows,
} from '../src/utils/payment.ts';
import {
  normalizeSecurityDigits,
  redactHonorRollStudents,
  sanitizeText,
} from '../src/utils/security.ts';
import {
  type BoardLessonItem,
  DEFAULT_STAGE_SCHEDULES,
  type HonorRollData,
  type StageSchedulesMap,
  type UrgentAnnouncementItem,
  isStudentGradeTabName,
  mergeAndRankBoardItems,
  normalizeSheetArabicText,
  parseAllBoardRowsFromSheet,
  parseAnnouncementsFromRows,
  parseCsvToRows,
  parseGvizResponse,
  parseHonorRollFromRows,
  parseSchedulesFromRows,
  parseStudentFromRows,
} from '../src/utils/sheetParsers.ts';

// Server-only spreadsheet identifiers (never sent to client bundle or API responses)
const GRADES_SPREADSHEET_ID =
  process.env.SHEETS_GRADES_ID || '1zwgiuQzBFJ7WpRvfp88KaE5z-3me9tx0MB6i4WYDaiQ';
const SCHEDULE_SPREADSHEET_ID =
  process.env.SHEETS_SCHEDULE_ID || '1m5y12DU0jgtBsShGVihBuzlk3pTVhKezIwGtTnV0x9A';
const BOARD_SPREADSHEET_ID =
  process.env.SHEETS_BOARD_ID || '1z8_TKEB9UjxieAdv0htzC6x0YioxeK4SSDM7PkjgSCo';

const PORTAL_TOKEN_SECRET =
  process.env.PORTAL_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PORTAL_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

const KNOWN_GRADE_GIDS: Record<string, string> = {
  'الرابع الابتدائي': '1004',
  'الخامس الابتدائي': '1005',
  'السادس الابتدائي': '1006',
  'الأول الإعدادي': '0',
  'الثاني الإعدادي': '1449564186',
  'الثالث الإعدادي': '65358771',
  'الأول الثانوي': '1007',
  'الثاني الثانوي': '1008',
  'الثالث الثانوي': '1009',
};

const KNOWN_BOARD_TAB_GIDS: Array<{ name: string; gid: string }> = [
  { name: 'سبورة الحصص', gid: '0' },
  { name: 'الرابع الابتدائي', gid: '104' },
  { name: 'الخامس الابتدائي', gid: '105' },
  { name: 'السادس الابتدائي', gid: '106' },
  { name: 'الأول الإعدادي', gid: '201' },
  { name: 'الثاني الإعدادي', gid: '202' },
  { name: 'الثالث الإعدادي', gid: '203' },
  { name: 'الأول الثانوي', gid: '301' },
  { name: 'الثاني الثانوي', gid: '302' },
  { name: 'الثالث الثانوي', gid: '303' },
];

const DEFAULT_ANNOUNCEMENT_GID = '514573363';
const DEFAULT_HONOR_ROLL_GID = '1349515247';
const DEFAULT_ATTENDANCE_GID = '213909958';
const DEFAULT_PAYMENT_GID = '99901';

const MAX_UPSTREAM_BYTES = 5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 8500;
const STALE_FALLBACK_WINDOW_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

const dataCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

async function fetchWithCoalescedCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  shouldCache: (val: T) => boolean = () => true
): Promise<T> {
  const now = Date.now();
  const cached = dataCache.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const existingFlight = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existingFlight) {
    return existingFlight;
  }

  const flight = (async () => {
    try {
      const value = await loader();
      if (shouldCache(value)) {
        if (dataCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = dataCache.keys().next().value;
          if (oldestKey) dataCache.delete(oldestKey);
        }
        dataCache.delete(key);
        dataCache.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
          staleUntil: Date.now() + STALE_FALLBACK_WINDOW_MS,
        });
      }
      return value;
    } catch (err) {
      if (cached && cached.staleUntil > Date.now()) {
        return cached.value;
      }
      throw err;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, flight);
  return flight;
}

async function fetchUpstreamText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: {
        Accept: 'text/csv,application/json,text/html;q=0.9',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > MAX_UPSTREAM_BYTES) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

async function discoverTabsServer(
  spreadsheetId: string
): Promise<Array<{ name: string; gid: string }>> {
  return fetchWithCoalescedCache(
    `tabs:${spreadsheetId}`,
    30_000,
    async () => {
      const html = await fetchUpstreamText(
        `https://docs.google.com/spreadsheets/d/${spreadsheetId}/htmlview?_t=${Date.now()}`
      );
      if (!html) return [];
      const matches = [
        ...html.matchAll(
          /items\.push\(\{name:\s*"([^"]+)",\s*pageUrl:\s*"[^"]+",\s*gid:\s*"(\d+)"/g
        ),
      ];
      return matches.map((m) => ({
        name: sanitizeText(m[1], 120),
        gid: sanitizeText(m[2], 32),
      }));
    },
    (tabs) => tabs.length > 0
  );
}

async function resolveGradeTabGid(gradeName: string): Promise<string | null> {
  if (KNOWN_GRADE_GIDS[gradeName]) return KNOWN_GRADE_GIDS[gradeName];

  const targetNorm = normalizeSheetArabicText(gradeName);
  for (const [k, gid] of Object.entries(KNOWN_GRADE_GIDS)) {
    if (normalizeSheetArabicText(k) === targetNorm) return gid;
  }

  const tabs = await discoverTabsServer(GRADES_SPREADSHEET_ID);
  const found = tabs.find((t) => normalizeSheetArabicText(t.name) === targetNorm);
  return found?.gid ?? null;
}

async function resolveSpecialTabGid(
  fallbackGid: string,
  matcher: (normName: string) => boolean
): Promise<string> {
  const tabs = await discoverTabsServer(GRADES_SPREADSHEET_ID);
  const found = tabs.find((t) => matcher(normalizeSheetArabicText(t.name)));
  return found?.gid || fallbackGid;
}

async function fetchTabRowsByGidOrSheet(
  spreadsheetId: string,
  gid: string | null,
  sheetName?: string,
  cacheTtlMs = 3000
): Promise<string[][]> {
  const cacheKey = `rows:${spreadsheetId}:${gid ?? ''}:${sheetName ?? ''}`;
  return fetchWithCoalescedCache(
    cacheKey,
    cacheTtlMs,
    async () => {
      const timestamp = Date.now();
      if (gid !== null) {
        const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${encodeURIComponent(
          gid
        )}&_t=${timestamp}`;
        const csvText = await fetchUpstreamText(csvUrl);
        if (csvText && !csvText.trim().startsWith('<!DOCTYPE html>')) {
          const rows = parseCsvToRows(csvText);
          if (rows.length > 0) return rows;
        }
      }

      if (sheetName) {
        const [textHeaders, textRows] = await Promise.all([
          fetchUpstreamText(
            `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
              sheetName
            )}&headers=1&_t=${timestamp}`
          ),
          fetchUpstreamText(
            `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
              sheetName
            )}&headers=0&_t=${timestamp}`
          ),
        ]);

        let headerLabels: string[] = [];
        if (textHeaders) {
          try {
            const s = textHeaders.indexOf('{');
            const e = textHeaders.lastIndexOf('}');
            if (s !== -1 && e !== -1) {
              const parsedH = JSON.parse(textHeaders.substring(s, e + 1));
              headerLabels = (parsedH?.table?.cols || []).map((c: { label?: string }) =>
                sanitizeText(c?.label, 120)
              );
            }
          } catch {
            // ignore
          }
        }

        if (textRows) {
          try {
            const rows = parseGvizResponse(textRows, headerLabels);
            if (rows.length > 0) {
              if (headerLabels.length > 0 && rows[0]) {
                for (let c = 0; c < Math.max(headerLabels.length, rows[0].length); c++) {
                  if (!rows[0][c] && headerLabels[c]) {
                    rows[0][c] = headerLabels[c];
                  }
                }
              }
              return rows;
            }
          } catch {
            // ignore
          }
        }
      } else if (gid !== null) {
        const gvizText = await fetchUpstreamText(
          `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&headers=0&gid=${encodeURIComponent(
            gid
          )}&_t=${timestamp}`
        );
        if (gvizText) {
          try {
            const rows = parseGvizResponse(gvizText);
            if (rows.length > 0) return rows;
          } catch {
            // ignore
          }
        }
      }

      return [];
    },
    (rows) => rows.length > 0
  );
}

export async function getAvailableGradesOnServer(defaultGrades: string[]): Promise<string[]> {
  const tabs = await discoverTabsServer(GRADES_SPREADSHEET_ID);
  if (tabs.length === 0) return defaultGrades;

  const merged = defaultGrades.filter((name) => isStudentGradeTabName(name));
  for (const t of tabs) {
    if (t.name && isStudentGradeTabName(t.name) && !merged.includes(t.name)) {
      merged.push(t.name);
    }
  }
  return merged;
}

export async function getPublicAnnouncementsOnServer(): Promise<UrgentAnnouncementItem[]> {
  const gid = await resolveSpecialTabGid(
    DEFAULT_ANNOUNCEMENT_GID,
    (norm) =>
      norm.includes('اعلان') ||
      norm.includes('تنبيه') ||
      norm.includes('شريط') ||
      norm.includes('عاجل')
  );
  const rows = await fetchTabRowsByGidOrSheet(GRADES_SPREADSHEET_ID, gid, undefined, 3000);
  return parseAnnouncementsFromRows(rows);
}

export async function getPublicHonorRollOnServer(): Promise<HonorRollData> {
  const gid = await resolveSpecialTabGid(
    DEFAULT_HONOR_ROLL_GID,
    (norm) =>
      norm.includes('شرف') ||
      norm.includes('اوائل') ||
      norm.includes('تكريم') ||
      norm.includes('متفوق')
  );
  const rows = await fetchTabRowsByGidOrSheet(GRADES_SPREADSHEET_ID, gid, undefined, 3500);
  const data = parseHonorRollFromRows(rows);
  return {
    ...data,
    students: redactHonorRollStudents(data.students),
  };
}

export async function getPublicSchedulesOnServer(): Promise<StageSchedulesMap> {
  const rows = await fetchTabRowsByGidOrSheet(SCHEDULE_SPREADSHEET_ID, '0', undefined, 5000);
  const parsed = parseSchedulesFromRows(rows);
  return parsed || DEFAULT_STAGE_SCHEDULES;
}

export async function lookupStudentOnServer(
  gradeName: string,
  studentCode: string
): Promise<StudentRecord | null> {
  const gid = await resolveGradeTabGid(gradeName);
  const rows = await fetchTabRowsByGidOrSheet(GRADES_SPREADSHEET_ID, gid, gradeName, 2500);
  if (rows.length === 0) return null;
  return parseStudentFromRows(rows, gradeName, studentCode);
}

// ============================================================================
// Server-side per-student attendance & payment aggregation (no PII in browser localStorage)
// ============================================================================

const serverAttendanceHistoryStore = new Map<
  string,
  Record<number, ObservedAttendanceMonthEntry>
>();
const MAX_OBSERVED_STUDENTS = 2500;

function getStudentHistoryKey(gradeName: string, studentCode: string): string {
  return `${normalizeSheetArabicText(gradeName)}__${normalizeSecurityDigits(studentCode)}`;
}

async function fetchAttendanceArchiveRowsServer(): Promise<string[][]> {
  const gid = await resolveSpecialTabGid(
    DEFAULT_ATTENDANCE_GID,
    (norm) => (norm.includes('حضور') || norm.includes('غياب')) && !norm.includes('قاعده')
  );
  return fetchTabRowsByGidOrSheet(GRADES_SPREADSHEET_ID, gid, undefined, 2500);
}

async function fetchAttendanceDatabaseEntriesServer(): Promise<AttendanceDatabaseEntry[]> {
  return fetchWithCoalescedCache(
    'attendance-database-entries',
    2500,
    async () => {
      const text = await fetchUpstreamText(
        `https://docs.google.com/spreadsheets/d/${GRADES_SPREADSHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(
          'قاعدة بيانات الحضور'
        )}&_t=${Date.now()}`
      );
      if (!text) return [];
      try {
        const rows = parseGvizResponse(text);
        return parseAttendanceDatabaseRows(rows);
      } catch {
        return [];
      }
    },
    (entries) => entries.length > 0
  );
}

export async function buildStudentAttendanceOnServer(
  student: StudentRecord
): Promise<StudentAttendanceData> {
  const studentKey = getStudentHistoryKey(student.grade, student.id);
  const priorHistory = serverAttendanceHistoryStore.get(studentKey) || {};

  const [archiveRows, databaseEntries] = await Promise.all([
    fetchAttendanceArchiveRowsServer(),
    fetchAttendanceDatabaseEntriesServer(),
  ]);

  const { attendance, updatedHistory } = buildStudentAttendanceData({
    student,
    databaseEntries,
    archiveRows,
    priorHistory,
    referenceDate: new Date(),
  });

  if (serverAttendanceHistoryStore.size >= MAX_OBSERVED_STUDENTS) {
    const oldest = serverAttendanceHistoryStore.keys().next().value;
    if (oldest) serverAttendanceHistoryStore.delete(oldest);
  }
  serverAttendanceHistoryStore.set(studentKey, updatedHistory);

  return attendance;
}

async function fetchPaymentDashboardRecordsServer(): Promise<StudentPaymentRecord[]> {
  return fetchWithCoalescedCache(
    'payment-dashboard-records',
    3000,
    async () => {
      const gid = await resolveSpecialTabGid(
        DEFAULT_PAYMENT_GID,
        (norm) =>
          (norm.includes('دفع') || norm.includes('مصاريف') || norm.includes('سداد')) &&
          !norm.includes('قاعده')
      );
      const rows = await fetchTabRowsByGidOrSheet(GRADES_SPREADSHEET_ID, gid, undefined, 3000);
      return parsePaymentDashboardRows(rows);
    },
    (recs) => recs.length > 0
  );
}

async function fetchPaymentDatabaseRecordsServer(): Promise<StudentPaymentRecord[]> {
  return fetchWithCoalescedCache(
    'payment-database-records',
    3000,
    async () => {
      const text = await fetchUpstreamText(
        `https://docs.google.com/spreadsheets/d/${GRADES_SPREADSHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(
          'قاعدة بيانات الدفع'
        )}&_t=${Date.now()}`
      );
      if (!text) return [];
      try {
        const rows = parseGvizResponse(text);
        return parsePaymentDatabaseRows(rows);
      } catch {
        return [];
      }
    },
    (recs) => recs.length > 0
  );
}

export async function buildStudentPaymentOnServer(
  gradeName: string,
  studentCode: string
): Promise<StudentPaymentSummary | null> {
  const [dashboardRecords, databaseRecords] = await Promise.all([
    fetchPaymentDashboardRecordsServer(),
    fetchPaymentDatabaseRecordsServer(),
  ]);
  const combinedRecords = [...dashboardRecords, ...databaseRecords];
  if (combinedRecords.length === 0) return null;
  return buildStudentPaymentSummary(combinedRecords, gradeName, studentCode, new Date());
}

export async function fetchBoardsForGradeOnServer(gradeName: string): Promise<BoardLessonItem[]> {
  const allBoards = await fetchWithCoalescedCache(
    'all-classroom-boards',
    4000,
    async () => {
      const discovered = await discoverTabsServer(BOARD_SPREADSHEET_ID);
      const tabsMap = new Map<string, { name: string; gid: string }>();
      for (const t of KNOWN_BOARD_TAB_GIDS) tabsMap.set(t.gid, t);
      for (const d of discovered) tabsMap.set(d.gid, d);

      const tabs = Array.from(tabsMap.values());
      const tabResults = await Promise.all(
        tabs.map(async (tab) => {
          const rows = await fetchTabRowsByGidOrSheet(
            BOARD_SPREADSHEET_ID,
            tab.gid,
            undefined,
            4000
          );
          if (rows.length === 0) return [];
          const fallbackGrade = tab.gid === '0' ? '' : tab.name;
          return parseAllBoardRowsFromSheet(rows, fallbackGrade);
        })
      );

      const combined = tabResults.flat();
      if (combined.length > 0) {
        return mergeAndRankBoardItems(combined);
      }

      const gvizText = await fetchUpstreamText(
        `https://docs.google.com/spreadsheets/d/${BOARD_SPREADSHEET_ID}/gviz/tq?tqx=out:json&gid=0&headers=0&_t=${Date.now()}`
      );
      if (gvizText && !gvizText.trim().startsWith('<!DOCTYPE html>')) {
        try {
          const rows = parseGvizResponse(gvizText);
          return mergeAndRankBoardItems(parseAllBoardRowsFromSheet(rows));
        } catch {
          return [];
        }
      }

      return [];
    },
    (items) => items.length > 0
  );

  const targetNorm = normalizeSheetArabicText(gradeName);
  return allBoards.filter(
    (item) =>
      item.grade === gradeName || normalizeSheetArabicText(item.grade) === targetNorm
  );
}

// ============================================================================
// HMAC-SHA256 Signed Short-Lived Student Portal Tokens
// ============================================================================

export interface PortalTokenPayload {
  grade: string;
  studentId: string;
  exp: number;
}

export function createPortalToken(grade: string, studentId: string): string {
  const payload: PortalTokenPayload = {
    grade,
    studentId,
    exp: Date.now() + PORTAL_TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', PORTAL_TOKEN_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyPortalToken(
  token: string | undefined | null,
  expectedGrade: string,
  expectedStudentCode: string
): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', PORTAL_TOKEN_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const bufProvided = Buffer.from(providedSig, 'utf8');
  const bufExpected = Buffer.from(expectedSig, 'utf8');
  if (bufProvided.length !== bufExpected.length) return false;
  if (!crypto.timingSafeEqual(bufProvided, bufExpected)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as PortalTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return false;
    }
    if (normalizeSheetArabicText(parsed.grade) !== normalizeSheetArabicText(expectedGrade)) {
      return false;
    }
    return isMatchingStudentCodeInternal(parsed.studentId, expectedStudentCode);
  } catch {
    return false;
  }
}

function isMatchingStudentCodeInternal(a: string, b: string): boolean {
  const cleanA = normalizeSecurityDigits(a);
  const cleanB = normalizeSecurityDigits(b);
  if (!cleanA || !cleanB) return false;
  if (cleanA === cleanB) return true;
  if (/^\d+$/.test(cleanA) && /^\d+$/.test(cleanB)) {
    return cleanA.replace(/^0+/, '') === cleanB.replace(/^0+/, '');
  }
  return false;
}
