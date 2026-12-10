import type { StudentRecord } from '../data/mockDatabase';
import {
  ACADEMIC_MONTHS_ORDER,
  ARABIC_MONTH_NAMES,
  type AttendanceSessionItem,
  type AttendanceSessionStatus,
  type MonthlyAttendanceRecord,
  type StudentAttendanceData,
  formatArabicSessionCount,
} from '../utils/attendance';
import type { StudentPaymentSummary } from '../utils/payment';
import { normalizeSecurityDigits } from '../utils/security';
import {
  DEFAULT_STAGE_SCHEDULES,
  type GradeScheduleGroup,
  type HonorRollData,
  type HonorRollStudent,
  type ScheduleSession,
  type StageSchedulesMap,
  type UrgentAnnouncementItem,
  isStudentGradeTabName,
  normalizeSheetArabicText,
} from '../utils/sheetParsers';

export {
  ACADEMIC_MONTHS_ORDER,
  ARABIC_MONTH_NAMES,
  DEFAULT_STAGE_SCHEDULES,
  formatArabicSessionCount,
  isStudentGradeTabName,
};

export type {
  AttendanceSessionItem,
  AttendanceSessionStatus,
  GradeScheduleGroup,
  HonorRollData,
  HonorRollStudent,
  MonthlyAttendanceRecord,
  ScheduleSession,
  StageSchedulesMap,
  StudentAttendanceData,
  StudentPaymentSummary,
  UrgentAnnouncementItem,
};

export class ApiRateLimitError extends Error {
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds = 30) {
    super(message);
    this.name = 'ApiRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface PublicBootstrapPayload {
  grades: string[];
  announcements: UrgentAnnouncementItem[];
  honorRoll: HonorRollData;
  schedules: StageSchedulesMap;
}

export interface StudentPortalRealtimeBundle {
  student: StudentRecord | null;
  attendance: StudentAttendanceData | null;
  payment: StudentPaymentSummary | null;
  paymentLoaded: boolean;
}

// ============================================================================
// Short-lived in-memory portal tokens & public snapshot memory cache (No PII in Storage)
// ============================================================================

const portalTokensByStudent = new Map<string, string>();
let cachedAnnouncementsMemory: UrgentAnnouncementItem[] = [];
let cachedHonorRollMemory: HonorRollData | null = null;
let cachedSchedulesMemory: StageSchedulesMap | null = null;

function buildStudentTokenKey(gradeName: string, studentCode: string): string {
  return `${normalizeSheetArabicText(gradeName)}__${normalizeSecurityDigits(studentCode)}`;
}

export function getPortalTokenForStudent(gradeName: string, studentCode: string): string {
  return portalTokensByStudent.get(buildStudentTokenKey(gradeName, studentCode)) || '';
}

export function clearPortalTokens(): void {
  portalTokensByStudent.clear();
}

export function purgeLegacyStudentStorage(): void {
  if (typeof window === 'undefined') return;
  const legacyPrefixes = [
    'elgazzar_student_',
    'elgazzar_attendance_',
    'elgazzar_payment_',
    'student_records_',
  ];
  try {
    for (const store of [window.localStorage, window.sessionStorage]) {
      if (!store) continue;
      const toRemove: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && legacyPrefixes.some((p) => key.startsWith(p))) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((k) => store.removeItem(k));
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export function getCachedAnnouncements(): UrgentAnnouncementItem[] {
  return cachedAnnouncementsMemory;
}

export function getCachedHonorRoll(): HonorRollData | null {
  return cachedHonorRollMemory;
}

// ============================================================================
// Public Bootstrap & Real-Time Public Feeds (/api/public/*)
// ============================================================================

async function fetchApiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 429) {
    let errBody: { error?: string; retryAfterSeconds?: number } = {};
    try {
      errBody = await res.json();
    } catch {
      // ignore
    }
    throw new ApiRateLimitError(
      errBody.error || 'تم إرسال طلبات كثيرة مؤقتاً، يرجى الانتظار قليلاً ثم المحاولة.',
      Number(errBody.retryAfterSeconds) || 30
    );
  }

  if (!res.ok) {
    let errMsg = '';
    try {
      const errBody = await res.json();
      if (errBody?.error) errMsg = String(errBody.error);
    } catch {
      // ignore
    }
    throw new Error(errMsg || `HTTP ${res.status}`);
  }

  return (await res.json()) as T;
}

export async function fetchPublicBootstrap(): Promise<PublicBootstrapPayload | null> {
  try {
    const data = await fetchApiJson<PublicBootstrapPayload>('/api/public/bootstrap');
    if (Array.isArray(data.announcements)) {
      cachedAnnouncementsMemory = data.announcements;
    }
    if (data.honorRoll) {
      cachedHonorRollMemory = data.honorRoll;
    }
    if (data.schedules) {
      cachedSchedulesMemory = data.schedules;
    }
    return data;
  } catch {
    return null;
  }
}

const PUBLIC_POLL_INTERVAL_MS = 5000;

export function subscribeToRealtimeAnnouncements(
  onUpdate: (items: UrgentAnnouncementItem[]) => void
): () => void {
  let stopped = false;
  let lastSerialized = JSON.stringify(cachedAnnouncementsMemory);

  const poll = async () => {
    if (stopped) return;
    try {
      const data = await fetchApiJson<{ announcements: UrgentAnnouncementItem[] }>(
        '/api/public/announcements'
      );
      if (stopped || !Array.isArray(data?.announcements)) return;
      cachedAnnouncementsMemory = data.announcements;
      const serialized = JSON.stringify(data.announcements);
      if (serialized !== lastSerialized) {
        lastSerialized = serialized;
        onUpdate(data.announcements);
      }
    } catch {
      // Silent retry on transient network error
    }
  };

  const intervalId = window.setInterval(poll, PUBLIC_POLL_INTERVAL_MS);
  const handleWake = () => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  };
  window.addEventListener('focus', handleWake);
  document.addEventListener('visibilitychange', handleWake);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    window.removeEventListener('focus', handleWake);
    document.removeEventListener('visibilitychange', handleWake);
  };
}

export function subscribeToRealtimeHonorRoll(
  onUpdate: (honorRoll: HonorRollData) => void
): () => void {
  let stopped = false;
  let lastSerialized = JSON.stringify(cachedHonorRollMemory);

  const poll = async () => {
    if (stopped) return;
    try {
      const data = await fetchApiJson<{ honorRoll: HonorRollData }>('/api/public/honor-roll');
      if (stopped || !data?.honorRoll) return;
      cachedHonorRollMemory = data.honorRoll;
      const serialized = JSON.stringify(data.honorRoll);
      if (serialized !== lastSerialized) {
        lastSerialized = serialized;
        onUpdate(data.honorRoll);
      }
    } catch {
      // Silent retry on transient network error
    }
  };

  const intervalId = window.setInterval(poll, PUBLIC_POLL_INTERVAL_MS + 1000);
  const handleWake = () => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  };
  window.addEventListener('focus', handleWake);
  document.addEventListener('visibilitychange', handleWake);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    window.removeEventListener('focus', handleWake);
    document.removeEventListener('visibilitychange', handleWake);
  };
}

export function subscribeToRealtimeScheduleUpdates(
  onUpdate: (schedules: StageSchedulesMap) => void
): () => void {
  let stopped = false;
  let lastSerialized = JSON.stringify(cachedSchedulesMemory);

  const poll = async () => {
    if (stopped) return;
    try {
      const data = await fetchApiJson<{ schedules: StageSchedulesMap }>('/api/public/schedules');
      if (stopped || !data?.schedules) return;
      cachedSchedulesMemory = data.schedules;
      const serialized = JSON.stringify(data.schedules);
      if (serialized !== lastSerialized) {
        lastSerialized = serialized;
        onUpdate(data.schedules);
      }
    } catch {
      // Silent retry on transient network error
    }
  };

  const intervalId = window.setInterval(poll, 8000);
  const handleWake = () => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  };
  window.addEventListener('focus', handleWake);
  document.addEventListener('visibilitychange', handleWake);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    window.removeEventListener('focus', handleWake);
    document.removeEventListener('visibilitychange', handleWake);
  };
}

// ============================================================================
// Single-Student Secure Lookup & Shared Real-Time Portal Stream (/api/student/*)
// ============================================================================

export async function fetchLiveStudentFromGoogleSheets(
  gradeName: string,
  studentCode: string
): Promise<{ student: StudentRecord | null }> {
  const res = await fetchApiJson<{
    found: boolean;
    student: StudentRecord | null;
    portalToken?: string;
  }>('/api/student/lookup', {
    method: 'POST',
    body: JSON.stringify({ grade: gradeName, studentCode }),
  });

  if (res.found && res.student) {
    if (res.portalToken) {
      portalTokensByStudent.set(buildStudentTokenKey(res.student.grade, res.student.id), res.portalToken);
      portalTokensByStudent.set(buildStudentTokenKey(gradeName, studentCode), res.portalToken);
    }
    return { student: res.student };
  }

  return { student: null };
}

interface StudentHubChannel {
  key: string;
  grade: string;
  studentCode: string;
  lastBundle: StudentPortalRealtimeBundle | null;
  studentListeners: Set<(student: StudentRecord) => void>;
  bundleListeners: Set<(bundle: StudentPortalRealtimeBundle) => void>;
  timerId: number | null;
  inFlight: boolean;
  cleanupEvents: (() => void) | null;
}

const activeStudentChannels = new Map<string, StudentHubChannel>();
const STUDENT_REALTIME_POLL_MS = 4000;

async function pollStudentChannel(channel: StudentHubChannel): Promise<void> {
  if (channel.inFlight) return;
  if (channel.studentListeners.size === 0 && channel.bundleListeners.size === 0) return;

  channel.inFlight = true;
  try {
    const portalToken = getPortalTokenForStudent(channel.grade, channel.studentCode);
    const data = await fetchApiJson<{
      student: StudentRecord | null;
      attendance: StudentAttendanceData | null;
      payment: StudentPaymentSummary | null;
    }>('/api/student/portal-data', {
      method: 'POST',
      body: JSON.stringify({
        grade: channel.grade,
        studentCode: channel.studentCode,
        portalToken,
      }),
    });

    if (channel.studentListeners.size === 0 && channel.bundleListeners.size === 0) {
      return;
    }

    const nextBundle: StudentPortalRealtimeBundle = {
      student: data.student ?? null,
      attendance: data.attendance ?? null,
      payment: data.payment ?? null,
      paymentLoaded: true,
    };

    const prevJson = JSON.stringify(channel.lastBundle);
    const nextJson = JSON.stringify(nextBundle);
    channel.lastBundle = nextBundle;

    if (prevJson !== nextJson) {
      if (nextBundle.student) {
        channel.studentListeners.forEach((cb) => cb(nextBundle.student!));
      }
      channel.bundleListeners.forEach((cb) => cb(nextBundle));
    }
  } catch {
    // On first transient failure when nothing loaded yet, still unlock loading skeleton on payment box
    if (!channel.lastBundle) {
      channel.bundleListeners.forEach((cb) =>
        cb({
          student: null,
          attendance: null,
          payment: null,
          paymentLoaded: true,
        })
      );
    }
  } finally {
    channel.inFlight = false;
  }
}

function getOrCreateStudentChannel(gradeName: string, studentCode: string): StudentHubChannel {
  const key = buildStudentTokenKey(gradeName, studentCode);
  let channel = activeStudentChannels.get(key);
  if (channel) return channel;

  channel = {
    key,
    grade: gradeName,
    studentCode,
    lastBundle: null,
    studentListeners: new Set(),
    bundleListeners: new Set(),
    timerId: null,
    inFlight: false,
    cleanupEvents: null,
  };

  const currentChannel = channel;
  currentChannel.timerId = window.setInterval(() => {
    void pollStudentChannel(currentChannel);
  }, STUDENT_REALTIME_POLL_MS);

  const handleWake = () => {
    if (document.visibilityState === 'visible') {
      void pollStudentChannel(currentChannel);
    }
  };
  window.addEventListener('focus', handleWake);
  document.addEventListener('visibilitychange', handleWake);

  currentChannel.cleanupEvents = () => {
    window.removeEventListener('focus', handleWake);
    document.removeEventListener('visibilitychange', handleWake);
  };

  activeStudentChannels.set(key, currentChannel);
  return currentChannel;
}

function teardownStudentChannelIfIdle(channel: StudentHubChannel): void {
  if (channel.studentListeners.size > 0 || channel.bundleListeners.size > 0) return;
  if (channel.timerId !== null) {
    window.clearInterval(channel.timerId);
  }
  channel.cleanupEvents?.();
  activeStudentChannels.delete(channel.key);
}

export function subscribeToRealtimeStudentUpdates(
  gradeName: string,
  studentCode: string,
  onUpdate: (student: StudentRecord) => void
): () => void {
  const channel = getOrCreateStudentChannel(gradeName, studentCode);
  channel.studentListeners.add(onUpdate);

  if (channel.lastBundle?.student) {
    onUpdate(channel.lastBundle.student);
  }
  void pollStudentChannel(channel);

  return () => {
    channel.studentListeners.delete(onUpdate);
    teardownStudentChannelIfIdle(channel);
  };
}

export function subscribeToRealtimeStudentPortalData(
  student: StudentRecord,
  onUpdate: (bundle: StudentPortalRealtimeBundle) => void
): () => void {
  const channel = getOrCreateStudentChannel(student.grade, student.id);
  channel.bundleListeners.add(onUpdate);

  if (channel.lastBundle) {
    onUpdate(channel.lastBundle);
  }
  void pollStudentChannel(channel);

  return () => {
    channel.bundleListeners.delete(onUpdate);
    teardownStudentChannelIfIdle(channel);
  };
}
