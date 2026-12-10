import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Barcode,
  Calendar,
  Camera,
  CheckCircle2,
  GraduationCap,
  Home,
  Layers,
  MessageCircle,
  PhoneCall,
  Share2,
  Sparkles,
  User,
} from 'lucide-react';
import {
  ALL_DEFAULT_GRADES,
  StudentRecord,
} from './data/mockDatabase';
import {
  STAGES,
  StageId,
  TEACHER_PHONE_LOCAL,
  buildGeneralWhatsAppUrl,
  evaluateStudentScores,
  getStageForGrade,
} from './utils/grading';
import { ConfettiOverlay } from './components/ConfettiOverlay';
import type { StudentPortalView } from './components/StudentDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UrgentAnnouncementBar } from './components/UrgentAnnouncementBar';
import { HonorRollSection } from './components/HonorRollSection';
import { UpdatesHubSection } from './components/UpdatesHubSection';
import { SiteFooter } from './components/SiteFooter';

const StudentDashboard = lazy(() =>
  import('./components/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const ClassroomBoardArchive = lazy(() =>
  import('./components/ClassroomBoardArchive').then((m) => ({ default: m.ClassroomBoardArchive }))
);
const ScheduleSection = lazy(() =>
  import('./components/ScheduleSection').then((m) => ({ default: m.ScheduleSection }))
);
const ContactPage = lazy(() =>
  import('./components/ContactPage').then((m) => ({ default: m.ContactPage }))
);

const SectionLoadingFallback: React.FC = () => (
  <div className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/25 rounded-3xl p-8 shadow-2xl flex flex-col items-center justify-center gap-3 text-center">
    <div className="w-9 h-9 rounded-full border-3 border-cyan-400/30 border-t-cyan-400 animate-spin" />
    <p className="text-xs sm:text-sm font-black text-cyan-200">جاري تحميل القسم...</p>
  </div>
);
import { validateStudentLookupInput } from './utils/security';
import {
  ApiRateLimitError,
  DEFAULT_STAGE_SCHEDULES,
  GradeScheduleGroup,
  HonorRollData,
  StageSchedulesMap,
  UrgentAnnouncementItem,
  clearPortalTokens,
  fetchLiveStudentFromGoogleSheets,
  fetchPublicBootstrap,
  getCachedAnnouncements,
  getCachedHonorRoll,
  isStudentGradeTabName,
  purgeLegacyStudentStorage,
  subscribeToRealtimeAnnouncements,
  subscribeToRealtimeHonorRoll,
  subscribeToRealtimeScheduleUpdates,
  subscribeToRealtimeStudentUpdates,
} from './services/sheetsService';

const HERO_BG_IMAGE = '/10010.png';
const HERO_BG_EXTERNAL = 'https://i.postimg.cc/wTdZfHFJ/10010.png';
const AVATAR_IMAGE = '/assets/aistudio/Picsart_26-09-19_10-18-54-766_95668d91.jpg';

type PageTab = 'home' | 'board' | 'schedule' | 'contact';

function formatStageScheduleSummary(groups: GradeScheduleGroup[]): string {
  const totalSessions = groups.reduce((acc, g) => acc + g.sessions.length, 0);
  if (totalSessions === 0) return 'لا توجد مجموعات مسجلة حالياً';

  const shortGrades = groups
    .map((g) => g.gradeTitle.replace(/^الصف\s+/, '').trim())
    .join(' · ');

  const countLabel =
    totalSessions === 1
      ? 'مجموعة واحدة'
      : totalSessions === 2
      ? 'مجموعتان'
      : totalSessions <= 10
      ? `${totalSessions} مجموعات`
      : `${totalSessions} مجموعة`;

  return `${countLabel} (${shortGrades})`;
}

const STAGE_CARDS: {
  id: StageId;
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
  accentGradient: string;
  iconBg: string;
  icon: 'primary' | 'prep' | 'secondary';
}[] = [
  {
    id: 'primary',
    shortTitle: 'الابتدائية',
    fullTitle: 'المرحلة الابتدائية',
    subtitle: 'الصف الرابع · الخامس · السادس',
    accentGradient: 'from-cyan-500/25 via-teal-500/15 to-transparent',
    iconBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/35',
    icon: 'primary',
  },
  {
    id: 'prep',
    shortTitle: 'الإعدادية',
    fullTitle: 'المرحلة الإعدادية',
    subtitle: 'الصف الأول · الثاني · الثالث',
    accentGradient: 'from-emerald-500/25 via-teal-500/15 to-transparent',
    iconBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    icon: 'prep',
  },
  {
    id: 'secondary',
    shortTitle: 'الثانوية',
    fullTitle: 'المرحلة الثانوية',
    subtitle: 'الصف الأول · الثاني · الثالث',
    accentGradient: 'from-violet-500/25 via-indigo-500/15 to-transparent',
    iconBg: 'bg-violet-500/20 text-violet-300 border-violet-400/35',
    icon: 'secondary',
  },
];

function renderMathStageIcon(icon: 'primary' | 'prep' | 'secondary') {
  if (icon === 'primary') {
    // مثلث هندسي قائم الزاوية (Set Square / Geometric Triangle)
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-7 h-7"
        aria-hidden="true"
      >
        <path d="M4 20L20 20L4 4Z" />
        <path d="M7.5 16.5L13.5 16.5L7.5 10.5Z" strokeWidth="1.6" />
        <path d="M4 16H8V20" strokeWidth="1.6" />
      </svg>
    );
  }

  if (icon === 'prep') {
    // برجل هندسي لرسم الدوائر والزوايا (Drafting Geometry Compass)
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-7 h-7"
        aria-hidden="true"
      >
        <path d="M12 2V4" />
        <circle cx="12" cy="6" r="2" />
        <path d="M10.5 7.5L5.5 20" />
        <path d="M13.5 7.5L18.5 20" />
        <path d="M7.5 14.5C9.2 15.8 14.8 15.8 16.5 14.5" strokeDasharray="2 2" />
      </svg>
    );
  }

  // رمز باي الرياضي (Pi Symbol π)
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-7 h-7"
      aria-hidden="true"
    >
      <path d="M4.5 7.5C6.5 6.5 9 6.5 19.5 6.5" />
      <path d="M9.5 6.5C9.3 11.5 8.5 15.5 6.5 18.5" />
      <path d="M15.2 6.5V15.5C15.2 17.4 16.2 18.5 17.8 18.5C18.8 18.5 19.5 17.9 19.8 17" />
    </svg>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState<PageTab>('home');
  const [availableGrades, setAvailableGrades] = useState<string[]>(ALL_DEFAULT_GRADES);
  const [selectedStage, setSelectedStage] = useState<StageId | null>(null);
  const [selectedScheduleStage, setSelectedScheduleStage] = useState<StageId | null>(null);
  const [stageSchedules, setStageSchedules] = useState<StageSchedulesMap>(DEFAULT_STAGE_SCHEDULES);
  const [selectedGrade, setSelectedGrade] = useState<string>('');
  const [studentIdInput, setStudentIdInput] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeStudent, setActiveStudent] = useState<StudentRecord | null>(null);
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);
  const [isLookupPageOpen, setIsLookupPageOpen] = useState<boolean>(false);
  const [urgentAnnouncements, setUrgentAnnouncements] = useState<UrgentAnnouncementItem[]>(() =>
    getCachedAnnouncements()
  );
  const [honorRollData, setHonorRollData] = useState<HonorRollData | null>(() =>
    getCachedHonorRoll()
  );
  const [activeHonorRank, setActiveHonorRank] = useState<number | null>(null);
  const [studentSubView, setStudentSubView] = useState<StudentPortalView>('choice');

  // مراجع متزامنة لمنع أي تحديث خلفي قديم من إعادة الطالب السابق بعد الضغط على "بحث عن طالب آخر"
  const activeStudentKeyRef = React.useRef<string | null>(null);
  const lookupSessionIdRef = React.useRef<number>(0);

  const clearCurrentStudentSelection = () => {
    lookupSessionIdRef.current += 1;
    activeStudentKeyRef.current = null;
    clearPortalTokens();
    setActiveStudent(null);
    setActiveHonorRank(null);
    setStudentSubView('choice');
    setStudentIdInput('');
    setErrorMessage(null);
    setIsLoading(false);
  };

  const handleStudentSubViewChange = (nextView: StudentPortalView) => {
    setStudentSubView((prev) => {
      if (prev === nextView) return prev;
      if (typeof window !== 'undefined' && nextView !== 'choice') {
        try {
          window.history.pushState({ studentSubView: nextView }, '');
        } catch {
          // تجاهل في حال تقييد التاريخ
        }
      }
      return nextView;
    });
  };

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const stateView = event.state?.studentSubView as StudentPortalView | undefined;
      if (stateView === 'grades' || stateView === 'attendance') {
        setStudentSubView(stateView);
      } else {
        setStudentSubView('choice');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleGoToGradesLookup = () => {
    clearCurrentStudentSelection();
    setActivePage('home');
    setIsLookupPageOpen(true);
    setSelectedStage(null);
    setSelectedGrade('');
  };

  // اشتراك لحظي (Real-time) عبر بوابة الخادم المؤمّنة للإعلانات العاجلة ولوحة الشرف والمواعيد والدرجات
  useEffect(() => {
    document.title = 'منصة مستر محمد الجزار -مدرس الرياضيات';
    purgeLegacyStudentStorage();

    fetchPublicBootstrap().then((boot) => {
      if (!boot) return;
      if (boot.grades.length > 0) {
        setAvailableGrades((prev) => {
          const merged = prev.filter((name) => isStudentGradeTabName(name));
          for (const g of boot.grades) {
            if (g && isStudentGradeTabName(g) && !merged.includes(g)) {
              merged.push(g);
            }
          }
          return merged;
        });
      }
      if (boot.announcements) setUrgentAnnouncements(boot.announcements);
      if (boot.honorRoll) setHonorRollData(boot.honorRoll);
      if (boot.schedules) setStageSchedules(boot.schedules);
    });

    const unsubscribeAnnouncements = subscribeToRealtimeAnnouncements((liveItems) => {
      setUrgentAnnouncements(liveItems);
    });
    const unsubscribeHonorRoll = subscribeToRealtimeHonorRoll((liveHonorRoll) => {
      setHonorRollData(liveHonorRoll);
    });
    const unsubscribeSchedule = subscribeToRealtimeScheduleUpdates((liveSchedules) => {
      setStageSchedules(liveSchedules);
    });
    return () => {
      unsubscribeAnnouncements();
      unsubscribeHonorRoll();
      unsubscribeSchedule();
    };
  }, []);

  // اشتراك لحظي (Real-time) لتحديث الشهادة تلقائياً فور تعديل الشيت مع منع عودة الطالب السابق عند عمل بحث جديد
  useEffect(() => {
    if (!activeStudent) {
      activeStudentKeyRef.current = null;
      return;
    }

    const expectedKey = `${activeStudent.grade}__${activeStudent.id}`;
    activeStudentKeyRef.current = expectedKey;
    const sessionAtStart = lookupSessionIdRef.current;

    const unsubscribe = subscribeToRealtimeStudentUpdates(
      activeStudent.grade,
      activeStudent.id,
      (updatedRecord) => {
        if (
          lookupSessionIdRef.current !== sessionAtStart ||
          activeStudentKeyRef.current !== expectedKey
        ) {
          return;
        }
        setActiveStudent((prev) => {
          if (!prev || prev.id !== updatedRecord.id || prev.grade !== updatedRecord.grade) {
            return prev;
          }
          if (JSON.stringify(prev) === JSON.stringify(updatedRecord)) {
            return prev;
          }
          return updatedRecord;
        });
      }
    );
    return () => unsubscribe();
  }, [activeStudent?.grade, activeStudent?.id]);

  const gradesForCurrentStage = useMemo(() => {
    if (!selectedStage) return [];
    const matched = availableGrades.filter((g) => getStageForGrade(g) === selectedStage);
    if (matched.length > 0) return matched;
    const fallbackStage = STAGES.find((s) => s.id === selectedStage);
    return fallbackStage ? fallbackStage.grades : [];
  }, [availableGrades, selectedStage]);

  const handleStageSelect = (stageId: StageId) => {
    clearCurrentStudentSelection();
    setSelectedStage(stageId);
    const stageGrades = availableGrades.filter((g) => getStageForGrade(g) === stageId);
    if (stageGrades.length > 0) {
      setSelectedGrade(stageGrades[0]);
    }
  };

  const handleBackToStages = () => {
    clearCurrentStudentSelection();
    setSelectedStage(null);
    setSelectedGrade('');
  };

  const handleReturnToFrontHome = () => {
    setActivePage('home');
    setIsLookupPageOpen(false);
    handleBackToStages();
  };

  const executeStudentLookup = async (gradeToSearch: string, codeToSearch: string) => {
    const check = validateStudentLookupInput(gradeToSearch, codeToSearch);
    if (!check.ok) {
      setErrorMessage(check.errorAr || 'يرجى التحقق من البيانات المدخلة.');
      return;
    }

    const currentSession = lookupSessionIdRef.current + 1;
    lookupSessionIdRef.current = currentSession;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const liveResult = await fetchLiveStudentFromGoogleSheets(check.grade, check.studentCode);
      if (lookupSessionIdRef.current !== currentSession) return;

      if (liveResult.student) {
        activeStudentKeyRef.current = `${liveResult.student.grade}__${liveResult.student.id}`;
        setStudentSubView('choice');
        setActiveStudent(liveResult.student);
        setErrorMessage(null);
      } else {
        activeStudentKeyRef.current = null;
        setActiveStudent(null);
        setErrorMessage(
          `الكود الآتي (${check.studentCode}) غير مسجل في شيت الصف ${check.grade}`
        );
      }
    } catch (err) {
      if (lookupSessionIdRef.current === currentSession) {
        if (err instanceof ApiRateLimitError) {
          setErrorMessage(err.message);
        } else if (err instanceof Error && err.message) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('حدث خطأ أثناء جلب النتيجة. يرجى المحاولة مرة أخرى.');
        }
      }
    } finally {
      if (lookupSessionIdRef.current === currentSession) {
        setIsLoading(false);
      }
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveHonorRank(null);
    executeStudentLookup(selectedGrade, studentIdInput);
  };

  const performanceSummary = useMemo(() => {
    if (!activeStudent) return null;
    return evaluateStudentScores(activeStudent.scores);
  }, [activeStudent]);

  return (
    <div
      dir="rtl"
      className="min-h-screen relative bg-slate-950 text-white font-['Cairo',sans-serif] overflow-x-hidden selection:bg-cyan-400 selection:text-slate-950"
    >
      {/* طبقة الصورة الخلفية مع حركة تكبيرية هادئة وناعمة تعطي حيوية للموقع */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none no-print"
      >
        <div
          style={{
            backgroundImage: `url('${HERO_BG_IMAGE}'), url('${HERO_BG_EXTERNAL}')`,
          }}
          className="w-full h-full bg-cover bg-center animate-bg-slow-zoom"
        />
        {/* طبقة تظليل هادئة تبرز جمال الخلفية والأقسام */}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-900/40 to-slate-950/75" />
      </div>

      {/* مؤثرات الاحتفال عند تحقيق تقدير 90% فأكثر داخل صفحة النتيجة */}
      <ConfettiOverlay
        active={Boolean(performanceSummary?.badge.triggerConfetti && studentSubView === 'grades')}
      />

      {/* 1. البار العلوي الثابت (Top Navigation Bar): صف واحد مدمج وأنيق على الهاتف والكمبيوتر */}
      <header className="sticky top-0 z-40 w-full bg-slate-950/85 backdrop-blur-xl border-b border-white/10 no-print">
        <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-3">
          {/* هوية المعلم المختصرة في الهيدر (تظهر على الشاشات المتوسطة والكبيرة لعدم تكرارها فوق البانر في الموبايل) */}
          <button
            type="button"
            onClick={handleReturnToFrontHome}
            className="hidden md:flex items-center gap-3 text-right cursor-pointer group shrink-0"
          >
            <div className="w-10 h-10 rounded-xl border-2 border-cyan-400/70 bg-slate-900 p-0.5 overflow-hidden shadow-md group-hover:border-emerald-400 transition-colors shrink-0">
              {!avatarLoadError ? (
                <img
                  src={AVATAR_IMAGE}
                  alt="مستر محمد الجزار"
                  onError={() => setAvatarLoadError(true)}
                  className="w-full h-full object-cover object-top rounded-lg"
                />
              ) : (
                <User className="w-5 h-5 text-cyan-400 m-auto" />
              )}
            </div>
            <div>
              <div className="text-sm font-black text-white group-hover:text-cyan-300 transition-colors whitespace-nowrap">
                مستر محمد الجزار
              </div>
              <div className="text-[11px] font-bold text-cyan-300/85 whitespace-nowrap">
                منصة الرياضيات · ابتدائي · إعدادي · ثانوي
              </div>
            </div>
          </button>

          {/* روابط الصفحات الأربع في البار العلوي — صف واحد متناسق يتسع الكلمات كاملة داخل كل زر */}
          <nav
            aria-label="التنقل الرئيسي"
            className="w-full md:w-auto flex items-center justify-between md:justify-start gap-1 sm:gap-1.5 bg-slate-900/90 p-1 sm:p-1.5 rounded-xl sm:rounded-2xl border border-white/10"
          >
            <button
              type="button"
              data-testid="nav-home"
              onClick={handleReturnToFrontHome}
              className={`flex-1 md:flex-initial px-2 sm:px-3.5 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'home'
                  ? 'bg-gradient-to-l from-cyan-500 to-teal-500 text-slate-950 shadow-md'
                  : 'text-slate-200 hover:text-white hover:bg-white/5'
              }`}
            >
              <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>الرئيسية</span>
            </button>

            <button
              type="button"
              data-testid="nav-board"
              onClick={() => {
                clearCurrentStudentSelection();
                setActivePage('board');
              }}
              className={`shrink-0 px-2.5 sm:px-3.5 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'board'
                  ? 'bg-gradient-to-l from-amber-500 to-yellow-500 text-slate-950 shadow-md'
                  : 'text-amber-300 hover:text-amber-200 hover:bg-amber-500/10 border border-amber-400/30'
              }`}
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>سبورة الحصص</span>
            </button>

            <button
              type="button"
              data-testid="nav-schedule"
              onClick={() => {
                setActivePage('schedule');
                setSelectedScheduleStage(null);
              }}
              className={`flex-1 md:flex-initial px-2 sm:px-3.5 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'schedule'
                  ? 'bg-gradient-to-l from-cyan-500 to-teal-500 text-slate-950 shadow-md'
                  : 'text-slate-200 hover:text-white hover:bg-white/5'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">المواعيد</span>
              <span className="hidden sm:inline">جدول المواعيد</span>
            </button>

            <button
              type="button"
              data-testid="nav-contact"
              onClick={() => setActivePage('contact')}
              className={`flex-1 md:flex-initial px-2 sm:px-3.5 py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-black flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'contact'
                  ? 'bg-gradient-to-l from-cyan-500 to-teal-500 text-slate-950 shadow-md'
                  : 'text-slate-200 hover:text-white hover:bg-white/5'
              }`}
            >
              <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">التواصل</span>
              <span className="hidden sm:inline">روابط التواصل</span>
            </button>
          </nav>
        </div>
      </header>

      {/* شريط الإعلانات العاجلة (Ticker) المتصل لحظياً بورقة "شريط الإعلانات" في شيت جوجل */}
      <UrgentAnnouncementBar announcements={urgentAnnouncements} />

      {/* المحتوى الرئيسي */}
      <main className="relative z-10 max-w-4xl mx-auto px-3.5 sm:px-4 py-5 sm:py-9 space-y-6 sm:space-y-8">
        {/* بانر ترحيبي متكامل يوضح خدمات المنصة ويوجه الطالب وولي الأمر فوراً (يختفي عند فتح الشهادة لعدم تكرار الهيدر) */}
        {!(activePage === 'home' && activeStudent && performanceSummary) && (
          <section className="relative overflow-hidden bg-gradient-to-br from-slate-900/95 via-slate-900/85 to-cyan-950/60 backdrop-blur-2xl border border-cyan-400/35 rounded-3xl p-4 sm:p-7 shadow-[0_20px_60px_rgba(6,182,212,0.14)] space-y-5 no-print">
            {/* شريط إضاءة علوي أنيق */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-cyan-400 via-emerald-400 to-amber-400 opacity-90" />

            {/* الصف العلوي: هوية مستر محمد الجزار + أزرار التثبيت والواتساب */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-5">
              <div className="flex flex-col sm:flex-row items-center gap-3.5 sm:gap-4 text-center sm:text-right">
                <div className="relative shrink-0">
                  <div
                    title="مستر محمد الجزار"
                    className="w-22 h-22 sm:w-26 sm:h-26 rounded-2xl border-2 border-cyan-400 ring-4 ring-cyan-400/15 bg-slate-900 p-1 overflow-hidden shadow-xl"
                  >
                    {!avatarLoadError ? (
                      <img
                        src={AVATAR_IMAGE}
                        alt="مستر محمد الجزار"
                        onError={() => setAvatarLoadError(true)}
                        className="w-full h-full object-cover object-top rounded-xl"
                      />
                    ) : (
                      <User className="w-12 h-12 text-cyan-400 m-auto" />
                    )}
                  </div>
                  <span
                    title="المنصة محدثة لحظياً"
                    className="absolute -bottom-1 -left-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950 ring-2 ring-emerald-400"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-black">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>منصة المتفوقين في الرياضيات</span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                    مستر محمد الجزار
                  </h1>
                  <p className="text-slate-200 text-xs sm:text-sm font-bold leading-relaxed">
                    خبير تدريس مادة الرياضيات للمراحل الابتدائية والإعدادية والثانوية
                  </p>
                  <p className="text-cyan-300 text-xs sm:text-sm font-black pt-0.5">
                    «تابع مستوى ابنك، حضوره، ودرجاته في مكان واحد.»
                  </p>
                </div>
              </div>

              {/* أزرار تثبيت التطبيق والتواصل السريع بتصميم متناسق بدون خروج النص عن الإطار */}
              <div className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:items-center gap-2.5 shrink-0">
                <PWAInstallButton />

                <a
                  href={buildGeneralWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[50px] px-3.5 py-2 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-emerald-400/45 hover:border-emerald-400 transition-all hover:-translate-y-0.5 group flex items-center justify-center sm:justify-start gap-2 shrink-0 shadow-md"
                >
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 group-hover:scale-105 transition-transform shrink-0">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div className="text-right min-w-0">
                    <div className="text-[10px] font-bold text-emerald-300 leading-tight whitespace-nowrap">
                      واتساب المستر
                    </div>
                    <div
                      dir="ltr"
                      className="text-xs sm:text-sm font-black text-white font-mono-num leading-tight mt-0.5 whitespace-nowrap"
                    >
                      {TEACHER_PHONE_LOCAL}
                    </div>
                  </div>
                </a>
              </div>
            </div>

            {/* شريط إحصائيات ومميزات المنصة السريعة */}
            {activePage === 'home' && !isLookupPageOpen && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <div className="px-3 py-2.5 rounded-2xl bg-slate-950/65 border border-white/10 text-center">
                  <div className="text-base sm:text-lg font-black text-cyan-300 font-mono-num">3</div>
                  <div className="text-[11px] font-bold text-slate-300">مراحل دراسية</div>
                </div>
                <div className="px-3 py-2.5 rounded-2xl bg-slate-950/65 border border-white/10 text-center">
                  <div className="text-base sm:text-lg font-black text-emerald-300 font-mono-num">9</div>
                  <div className="text-[11px] font-bold text-slate-300">صفوف تعليمية</div>
                </div>
                <div className="px-3 py-2.5 rounded-2xl bg-slate-950/65 border border-white/10 text-center">
                  <div className="text-base sm:text-lg font-black text-amber-300">لحظي</div>
                  <div className="text-[11px] font-bold text-slate-300">تحديث الدرجات والحضور</div>
                </div>
                <div className="px-3 py-2.5 rounded-2xl bg-slate-950/65 border border-white/10 text-center">
                  <div className="text-base sm:text-lg font-black text-sky-300">PDF</div>
                  <div className="text-[11px] font-bold text-slate-300">شهادة تقييم فورية</div>
                </div>
              </div>
            )}

            {/* يظهر في الواجهة الأمامية فقط: أزرار الخدمات الرئيسية واضحة بالكامل ومكتملة النص */}
            {activePage === 'home' && !isLookupPageOpen && (
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>اختر القسم المطلوب واضغط عليه:</span>
                  </div>
                </div>

                {/* الزران الأساسيان بحجم واضح وكامل النص على الهاتف */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    data-testid="hero-cta-grades"
                    onClick={handleGoToGradesLookup}
                    className="w-full p-3.5 sm:p-4 rounded-2xl bg-gradient-to-l from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 shadow-lg flex items-center justify-between gap-3 cursor-pointer transition-all active:scale-[0.99] text-right"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                        <Award className="w-6 h-6 text-slate-950 stroke-[2.2]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-black text-slate-950 leading-snug">
                          استعلام الدرجات والحضور
                        </div>
                        <div className="text-[11px] font-bold text-slate-900/85 mt-0.5">
                          ادخل كود الطالب لعرض النتيجة أو سجل الحضور
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/15 text-slate-950 text-xs font-black whitespace-nowrap shrink-0">
                      اضغط هنا ←
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="hero-cta-boards"
                    onClick={() => {
                      clearCurrentStudentSelection();
                      setActivePage('board');
                    }}
                    className="w-full p-3.5 sm:p-4 rounded-2xl bg-gradient-to-l from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-lg flex items-center justify-between gap-3 cursor-pointer transition-all active:scale-[0.99] text-right"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-950/15 flex items-center justify-center shrink-0">
                        <Camera className="w-6 h-6 text-slate-950 stroke-[2.2]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-black text-slate-950 leading-snug">
                          📸 سبورة الحصص والملخصات
                        </div>
                        <div className="text-[11px] font-bold text-slate-900/85 mt-0.5">
                          صور شرح السبورة والواجبات لكل حصة
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/15 text-slate-950 text-xs font-black whitespace-nowrap shrink-0">
                      اضغط هنا ←
                    </span>
                  </button>
                </div>

                {/* الزران الإضافيان (جدول المواعيد + قنوات التواصل والملازم) بنص كامل وواضح */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="hero-cta-schedule"
                    onClick={() => {
                      setActivePage('schedule');
                      setSelectedScheduleStage(null);
                    }}
                    className="w-full p-3 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-cyan-400/40 hover:border-cyan-400 flex items-center justify-between gap-2.5 cursor-pointer transition-all text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-white">
                          جدول مواعيد المجموعات
                        </div>
                        <div className="text-[11px] font-bold text-slate-300">
                          مواعيد جميع الصفوف وحجز مجموعة
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-cyan-300 whitespace-nowrap shrink-0">
                      عرض ←
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePage('contact')}
                    className="w-full p-3 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-emerald-400/40 hover:border-emerald-400 flex items-center justify-between gap-2.5 cursor-pointer transition-all text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
                        <MessageCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-white">
                          روابط التواصل والملازم
                        </div>
                        <div className="text-[11px] font-bold text-slate-300">
                          واتساب · فيسبوك · يوتيوب · العنوان
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-emerald-300 whitespace-nowrap shrink-0">
                      عرض ←
                    </span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* قسم لوحة الشرف للمتفوقين ومركز التحديثات (يظهر في الصفحة الرئيسية) */}
        {activePage === 'home' && !isLookupPageOpen && !activeStudent && (
          <div className="space-y-6">
            <HonorRollSection data={honorRollData} />
            <UpdatesHubSection
              announcements={urgentAnnouncements}
              onOpenSchedule={() => {
                setSelectedScheduleStage(null);
                setActivePage('schedule');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenLookup={() => {
                setIsLookupPageOpen(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        )}

        {/* التبديل بين الصفحات الثلاث (الرئيسية · جدول المواعيد · روابط التواصل) */}
        <AnimatePresence>
          {activePage === 'home' && isLookupPageOpen && (
            <motion.div
              key="page-home-lookup"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <AnimatePresence>
                {/* 1. صفحة اختيار المرحلة الدراسية (تظهر فقط بعد الضغط على زر "استعلام عن الحضور والدرجات") */}
                {!selectedStage ? (
                  <motion.section
                    key="view-select-stage"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.25 }}
                    className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <button
                        type="button"
                        onClick={handleReturnToFrontHome}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/15 text-cyan-300 text-xs sm:text-sm font-black transition-all cursor-pointer"
                      >
                        <ArrowRight className="w-4 h-4" />
                        <span>العودة للرئيسية</span>
                      </button>

                      <span className="px-3.5 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-black">
                        استعلام عن الحضور والدرجات
                      </span>
                    </div>

                    <div className="text-center sm:text-right space-y-2">
                      <h2 className="text-lg sm:text-xl font-black text-white flex items-center justify-center sm:justify-start gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 to-teal-500 text-slate-950 flex items-center justify-center text-sm font-black shadow-sm shrink-0">
                          1
                        </span>
                        <span>اختر المرحلة الدراسية للاستعلام عن الدرجات والحضور</span>
                      </h2>
                      <p className="text-xs sm:text-sm font-bold text-slate-300 leading-relaxed">
                        اضغط على المرحلة الدراسية الخاصة بالطالب للانتقال إلى صفحة اختيار الصف وإدخال الكود، لتظهر لك البيانات والدرجات والحضور والتقييمات بالتفصيل
                      </p>
                    </div>

                    <div
                      role="tablist"
                      aria-label="اختر المرحلة الدراسية"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-4"
                    >
                      {STAGE_CARDS.map((stage) => (
                        <button
                          key={stage.id}
                          type="button"
                          role="tab"
                          aria-selected={false}
                          data-testid={`stage-card-${stage.id}`}
                          onClick={() => handleStageSelect(stage.id)}
                          className="group relative p-6 rounded-3xl text-right transition-all cursor-pointer overflow-hidden border-2 bg-slate-950/65 hover:bg-gradient-to-br hover:from-cyan-500/25 hover:via-teal-600/20 hover:to-slate-900/90 border-white/15 hover:border-cyan-400 hover:shadow-[0_15px_35px_rgba(6,182,212,0.28)] hover:scale-[1.02] flex flex-col justify-between gap-5"
                        >
                          <div className="flex items-center justify-between w-full">
                            <div
                              className={`w-13 h-13 rounded-2xl border flex items-center justify-center transition-transform group-hover:scale-105 ${stage.iconBg}`}
                            >
                              {renderMathStageIcon(stage.icon)}
                            </div>

                            <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 group-hover:bg-cyan-400 group-hover:text-slate-950 transition-colors">
                              دخول المرحلة ←
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-xl sm:text-2xl font-black text-white">
                              {stage.shortTitle}
                            </div>
                            <div className="text-xs font-bold text-slate-300">
                              {stage.subtitle}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.section>
                ) : !activeStudent || !performanceSummary ? (
                  /* 2. صفحة المرحلة المختارة (اختيار الصف الدراسي + كتابة كود الطالب) */
                  <motion.form
                    key={`view-stage-lookup-${selectedStage}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.25 }}
                    onSubmit={handleFormSubmit}
                    className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-6"
                  >
                    {/* شريط علوي داخل صفحة المرحلة مع زر الرجوع لتغيير المرحلة */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3.5 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs sm:text-sm font-black">
                          {STAGE_CARDS.find((s) => s.id === selectedStage)?.fullTitle}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid="back-to-stages-btn"
                        onClick={handleBackToStages}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-black text-xs sm:text-sm transition-all cursor-pointer"
                      >
                        <ArrowRight className="w-4 h-4 text-cyan-300" />
                        <span>تغيير المرحلة الدراسية</span>
                      </button>
                    </div>

                    {/* اختيار الصف الدراسي */}
                    <div className="space-y-3">
                      <label className="text-sm sm:text-base font-black text-white flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center text-sm font-black">
                          1
                        </span>
                        <span>اختر الصف الدراسي</span>
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {gradesForCurrentStage.map((grade, idx) => {
                          const isGradeSelected = selectedGrade === grade;
                          const isLastOdd =
                            gradesForCurrentStage.length % 2 === 1 &&
                            idx === gradesForCurrentStage.length - 1;

                          return (
                            <button
                              key={grade}
                              type="button"
                              data-testid={`grade-box-${grade}`}
                              onClick={() => {
                                setSelectedGrade(grade);
                                if (errorMessage) setErrorMessage(null);
                              }}
                              className={`${
                                isLastOdd ? 'sm:col-span-2' : ''
                              } p-4 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                isGradeSelected
                                  ? 'bg-gradient-to-l from-cyan-500/25 via-teal-500/20 to-emerald-500/20 border-cyan-400 text-white shadow-[0_8px_20px_rgba(6,182,212,0.2)]'
                                  : 'bg-slate-950/60 hover:bg-slate-950/85 border-white/10 hover:border-cyan-400/40 text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                    isGradeSelected
                                      ? 'bg-cyan-400 text-slate-950'
                                      : 'bg-white/10 text-cyan-300'
                                  }`}
                                >
                                  <Layers className="w-4 h-4" />
                                </div>
                                <span className="font-black text-sm sm:text-base text-white whitespace-nowrap truncate">
                                  الصف {grade}
                                </span>
                              </div>

                              {isGradeSelected ? (
                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-cyan-400/20 border border-cyan-300/50 text-cyan-200 text-xs font-black shrink-0">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300" />
                                  <span>مُختار</span>
                                </span>
                              ) : (
                                <span className="text-xs font-bold text-slate-400 shrink-0">
                                  اختيار
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* كتابة كود الطالب وعرض الشهادة */}
                    <div className="space-y-3 pt-2 border-t border-white/10">
                      <label
                        htmlFor="student-code-input"
                        className="text-sm sm:text-base font-black text-white flex items-center gap-2.5"
                      >
                        <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 flex items-center justify-center text-sm font-black">
                          2
                        </span>
                        <span>اكتب كود الطالب في «الصف {selectedGrade}»</span>
                      </label>

                      <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                          <input
                            id="student-code-input"
                            data-testid="student-code-input"
                            type="text"
                            inputMode="numeric"
                            maxLength={40}
                            autoComplete="off"
                            spellCheck={false}
                            value={studentIdInput}
                            onChange={(e) => {
                              setStudentIdInput(e.target.value);
                              if (errorMessage) setErrorMessage(null);
                            }}
                            placeholder="اكتب كود الطالب هنا..."
                            className="bg-slate-950/85 border-2 border-white/15 text-white placeholder:text-slate-400 rounded-2xl p-4 pr-12 w-full font-black text-sm sm:text-base focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25 transition-all"
                          />
                          <Barcode className="w-5 h-5 text-cyan-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>

                        <button
                          type="submit"
                          disabled={isLoading}
                          data-testid="search-submit-btn"
                          className="px-7 py-4 rounded-2xl bg-gradient-to-l from-cyan-500 via-teal-400 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-black text-sm sm:text-base shadow-[0_10px_25px_rgba(6,182,212,0.35)] hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Award className="w-5 h-5 stroke-[2.5]" />
                          <span>{isLoading ? 'جاري البحث...' : 'بحث وعرض البيانات'}</span>
                        </button>
                      </div>

                      {errorMessage && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          role="alert"
                          data-testid="search-error-alert"
                          className="flex items-center gap-2.5 p-4 rounded-2xl bg-rose-500/20 border border-rose-400/50 text-rose-100 text-sm font-black text-right"
                        >
                          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                          <span>{errorMessage}</span>
                        </motion.div>
                      )}
                    </div>
                  </motion.form>
                ) : (
                  /* 3. صفحة عرض الشهادة */
                  <motion.div
                    key="view-student-certificate"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-4"
                  >
                    {/* اختصار سريع لفتح سبورة الحصص الخاصة بصف الطالب (يظهر في شاشة بيانات الطالب الرئيسية فقط) */}
                    {studentSubView === 'choice' && (
                      <div
                        data-testid="student-board-shortcut-banner"
                        className="no-print flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/85 border border-amber-400/40 shadow-lg"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                            <Camera className="w-5 h-5" />
                          </div>
                          <div className="text-right">
                            <div className="text-xs sm:text-sm font-black text-white">
                              📸 سبورة الحصص والملخصات — الصف {activeStudent.grade}
                            </div>
                            <div className="text-[11px] font-bold text-amber-300/90">
                              تصفح صور سبورات الحصص والواجبات الخاصة بصفك الآن
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePage('board')}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black shrink-0 cursor-pointer shadow-md"
                        >
                          فتح سبورة الحصص ←
                        </button>
                      </div>
                    )}

                    <Suspense fallback={<SectionLoadingFallback />}>
                      <StudentDashboard
                        key={`student-result-${activeStudent.grade}-${activeStudent.id}`}
                        student={activeStudent}
                        summary={performanceSummary}
                        hideStudentCode={Boolean(activeHonorRank)}
                        honorRank={activeHonorRank}
                        activeView={studentSubView}
                        onViewChange={handleStudentSubViewChange}
                        backButtonLabel={
                          activeHonorRank ? 'العودة للوحة الشرف' : 'بحث عن طالب آخر'
                        }
                        onResetSearch={() => {
                          const cameFromHonorRoll = Boolean(activeHonorRank);
                          clearCurrentStudentSelection();
                          if (cameFromHonorRoll) {
                            setIsLookupPageOpen(false);
                            setSelectedStage(null);
                            setSelectedGrade('');
                          }
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      />
                    </Suspense>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* صفحة سبورة الحصص والملخصات (مربوطة لحظياً بالشيت ومحمية بكود الطالب) */}
          {activePage === 'board' && (
            <motion.div
              key="page-board"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              data-testid="board-page"
              className="space-y-6 text-right"
            >
              <Suspense fallback={<SectionLoadingFallback />}>
                <ClassroomBoardArchive
                  activeStudent={activeStudent}
                  availableGrades={availableGrades}
                  isLoadingStudent={isLoading}
                  errorMessage={errorMessage}
                  onLookupStudent={executeStudentLookup}
                  onSwitchStudent={() => {
                    clearCurrentStudentSelection();
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {/* الصفحة الثانية: جدول المواعيد (مفصولة في مكون مستقل مع بحث سريع) */}
          {activePage === 'schedule' && (
            <Suspense fallback={<SectionLoadingFallback />}>
              <ScheduleSection
                stageCards={STAGE_CARDS}
                stageSchedules={stageSchedules}
                selectedScheduleStage={selectedScheduleStage}
                onSelectStage={setSelectedScheduleStage}
                onBackHome={() => setActivePage('home')}
                formatStageScheduleSummary={formatStageScheduleSummary}
              />
            </Suspense>
          )}

          {/* الصفحة الثالثة: روابط التواصل والمحتوى والمكان */}
          {activePage === 'contact' && (
            <Suspense fallback={<SectionLoadingFallback />}>
              <ContactPage onBackHome={() => setActivePage('home')} />
            </Suspense>
          )}
        </AnimatePresence>
      </main>

      {/* فوتر احترافي منظم للمنصة */}
      <SiteFooter
        onNavigate={(page) => {
          if (page === 'home') {
            handleReturnToFrontHome();
          } else if (page === 'board') {
            clearCurrentStudentSelection();
            setActivePage('board');
          } else if (page === 'schedule') {
            setSelectedScheduleStage(null);
            setActivePage('schedule');
          } else {
            setActivePage('contact');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* شريط تنقل سفلي ثابت على الهاتف لتجربة تطبيق احترافية */}
      <nav
        aria-label="التنقل السريع على الهاتف"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-50 bg-slate-950/92 backdrop-blur-2xl border-t border-cyan-400/25 px-2 py-1.5 shadow-[0_-8px_30px_rgba(0,0,0,0.45)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={handleReturnToFrontHome}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
              activePage === 'home'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>الرئيسية</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearCurrentStudentSelection();
              setActivePage('board');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
              activePage === 'board'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                : 'text-slate-400 hover:text-amber-200'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>السبورة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedScheduleStage(null);
              setActivePage('schedule');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
              activePage === 'schedule'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/35'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>المواعيد</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActivePage('contact');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
              activePage === 'contact'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Share2 className="w-4 h-4" />
            <span>التواصل</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
