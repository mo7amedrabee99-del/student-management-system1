import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Ban,
  BookOpen,
  Calculator,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  Download,
  FileSpreadsheet,
  Flame,
  Gift,
  GraduationCap,
  Hash,
  MessageCircle,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import {
  ParsedScoreCard,
  StudentPerformanceSummary,
  TEACHER_PHONE_LOCAL,
  buildStudentWhatsAppUrl,
} from '../utils/grading';
import { StudentRecord } from '../data/mockDatabase';
import {
  ACADEMIC_MONTHS_ORDER,
  ARABIC_MONTH_NAMES,
  StudentAttendanceData,
  formatArabicSessionCount,
  subscribeToRealtimeStudentPortalData,
} from '../services/sheetsService';
import {
  PaymentStatusTone,
  StudentPaymentSummary,
  applyCalendarDeadlineToPaymentSummary,
} from '../utils/payment';

import {
  renderAttendanceCanvas,
  renderCertificateCanvas,
  downloadCanvasAsPdf,
  downloadCanvasAsPng,
} from '../utils/pdfExport';
import { StudentProgressChart } from './StudentProgressChart';
import { StudentInsightsCard } from './StudentInsightsCard';

const TEACHER_AVATAR_URL = '/assets/aistudio/Picsart_26-09-19_10-18-54-766_95668d91.jpg';

export type StudentPortalView = 'choice' | 'grades' | 'attendance';
type AttendanceSessionFilter = 'all' | 'present' | 'absent' | 'cancelled' | 'upcoming';

interface StudentDashboardProps {
  student: StudentRecord;
  summary: StudentPerformanceSummary;
  onResetSearch: () => void;
  hideStudentCode?: boolean;
  honorRank?: number | null;
  backButtonLabel?: string;
  activeView?: StudentPortalView;
  onViewChange?: (view: StudentPortalView) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  student,
  summary,
  onResetSearch,
  hideStudentCode = false,
  honorRank = null,
  backButtonLabel,
  activeView: controlledView,
  onViewChange,
}) => {
  const [internalTab, setInternalTab] = useState<StudentPortalView>('choice');
  const activeTab: StudentPortalView = controlledView ?? internalTab;

  const [avatarError, setAvatarError] = useState(false);
  const [isExportingImage, setIsExportingImage] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportStatusBanner, setExportStatusBanner] = useState<string | null>(null);
  const [attendanceData, setAttendanceData] = useState<StudentAttendanceData | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<StudentPaymentSummary | null>(null);
  const [isPaymentLoaded, setIsPaymentLoaded] = useState<boolean>(false);
  const [sessionFilter, setSessionFilter] = useState<AttendanceSessionFilter>('all');
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState<boolean>(false);
  const [highlightedSessionIndex, setHighlightedSessionIndex] = useState<number | null>(null);
  const monthDropdownRef = useRef<HTMLDivElement | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => {
    const m = new Date().getMonth() + 1;
    return [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6].includes(m) ? m : 11;
  });

  useEffect(() => {
    if (!isMonthMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (monthDropdownRef.current && !monthDropdownRef.current.contains(event.target as Node)) {
        setIsMonthMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMonthMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isMonthMenuOpen]);

  const handleSelectMonth = (monthNumber: number) => {
    setSelectedMonth(monthNumber);
    setSessionFilter('all');
    setHighlightedSessionIndex(null);
    setIsMonthMenuOpen(false);
  };

  const handleStepMonth = (direction: -1 | 1) => {
    const monthsList = attendanceData?.availableMonths || ACADEMIC_MONTHS_ORDER;
    const currentIdx = monthsList.indexOf(selectedMonth);
    if (currentIdx === -1) return;
    const nextIdx = currentIdx + direction;
    if (nextIdx >= 0 && nextIdx < monthsList.length) {
      handleSelectMonth(monthsList[nextIdx]);
    }
  };

  const navigateSubView = (nextView: StudentPortalView) => {
    setIsMonthMenuOpen(false);
    if (onViewChange) {
      onViewChange(nextView);
    } else {
      setInternalTab(nextView);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // الاشتراك اللحظي الموحد في الحضور والغياب وحالة الدفع عبر طلب خادم واحد مؤمّن
  useEffect(() => {
    setIsPaymentLoaded(false);
    const unsubscribe = subscribeToRealtimeStudentPortalData(student, (bundle) => {
      if (bundle.attendance) {
        setAttendanceData(bundle.attendance);
      }
      setPaymentSummary(bundle.payment ?? null);
      if (bundle.paymentLoaded) {
        setIsPaymentLoaded(true);
      }
    });

    const calendarTimer = window.setInterval(() => {
      setPaymentSummary((prev) =>
        prev ? applyCalendarDeadlineToPaymentSummary(prev, new Date()) : prev
      );
    }, 30000);

    return () => {
      unsubscribe();
      window.clearInterval(calendarTimer);
    };
  }, [student.id, student.grade, student.rawGroup, student.group]);

  const { overallPercentage, totalEarned, totalMax, parsedCards, badge } = summary;

  // Circular SVG gauge parameters
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, Math.max(0, overallPercentage)) / 100) * circumference;

  const gaugeStrokeColor =
    badge.tier === 'legendary'
      ? '#10B981' // Emerald
      : badge.tier === 'distinguished'
        ? '#06B6D4' // Cyan
        : badge.tier === 'rising'
          ? '#38BDF8' // Sky
          : '#F43F5E'; // Rose

  const whatsAppUrl = buildStudentWhatsAppUrl({
    name: student.name,
    grade: student.grade,
    id: student.id,
    percentage: overallPercentage,
  });

  const issueDateFormatted = new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  const showExportSuccess = (msg: string) => {
    setExportStatusBanner(msg);
    window.setTimeout(() => {
      setExportStatusBanner((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handlePrintPaperFallback = () => {
    try {
      window.print();
    } catch {
      // ignore if sandbox blocks window.print
    }
  };

  const currentMonthRecord = attendanceData?.months?.[selectedMonth] || null;
  const filteredSessions = currentMonthRecord
    ? currentMonthRecord.sessions.filter((sess) => {
        if (sessionFilter === 'all') return true;
        if (sessionFilter === 'present') {
          return sess.status === 'present' || sess.status === 'excused' || sess.status === 'late';
        }
        if (sessionFilter === 'absent') return sess.status === 'absent';
        if (sessionFilter === 'cancelled') return sess.status === 'cancelled';
        return sess.status === 'upcoming';
      })
    : [];
  const missedSessionsInMonth = currentMonthRecord
    ? currentMonthRecord.sessions.filter((sess) => sess.status === 'absent')
    : [];

  /**
   * تحميل الشهادة كصورة عالية الدقة (PNG)
   */
  const handleDownloadCertificateImage = async () => {
    setIsExportingImage(true);
    try {
      const { canvas } = await renderCertificateCanvas({
        student,
        summary,
        teacherAvatarUrl: TEACHER_AVATAR_URL,
        issueDateFormatted,
        hideStudentCode,
        honorRank,
      });
      downloadCanvasAsPng(canvas, `شهادة-${student.name}-مستر-محمد-الجزار`);
      showExportSuccess('تم تحميل صورة الشهادة بجودة عالية بنجاح.');
    } finally {
      setIsExportingImage(false);
    }
  };

  /**
   * تصدير وتحميل الشهادة كملف PDF احترافي جاهز للفتح والمشاركة
   */
  const handleDownloadCertificatePdf = async () => {
    setIsExportingPdf(true);
    try {
      const { canvas, logicalWidth, logicalHeight } = await renderCertificateCanvas({
        student,
        summary,
        teacherAvatarUrl: TEACHER_AVATAR_URL,
        issueDateFormatted,
        hideStudentCode,
        honorRank,
      });
      downloadCanvasAsPdf(
        canvas,
        logicalWidth,
        logicalHeight,
        `شهادة-${student.name}-مستر-محمد-الجزار`
      );
      showExportSuccess('تم إنشاء وتحميل ملف شهادة النتيجة (PDF) بنجاح.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  /**
   * تحميل بيان سجل الحضور الشهري كصورة عالية الدقة (PNG)
   */
  const handleDownloadAttendanceImage = async () => {
    if (!currentMonthRecord || !attendanceData) return;
    setIsExportingImage(true);
    try {
      const { canvas } = await renderAttendanceCanvas({
        student,
        attendanceData,
        monthRecord: currentMonthRecord,
        teacherAvatarUrl: TEACHER_AVATAR_URL,
        issueDateFormatted,
        hideStudentCode,
      });
      downloadCanvasAsPng(
        canvas,
        `حضور-${student.name}-${currentMonthRecord.monthNameAr}-مستر-محمد-الجزار`
      );
      showExportSuccess('تم تحميل صورة سجل الحضور الشهري بنجاح.');
    } finally {
      setIsExportingImage(false);
    }
  };

  /**
   * تصدير وتحميل سجل الحضور الشهري كملف PDF احترافي شامل المسار الزمني والتفاصيل
   */
  const handleDownloadAttendancePdf = async () => {
    if (!currentMonthRecord || !attendanceData) return;
    setIsExportingPdf(true);
    try {
      const { canvas, logicalWidth, logicalHeight } = await renderAttendanceCanvas({
        student,
        attendanceData,
        monthRecord: currentMonthRecord,
        teacherAvatarUrl: TEACHER_AVATAR_URL,
        issueDateFormatted,
        hideStudentCode,
      });
      downloadCanvasAsPdf(
        canvas,
        logicalWidth,
        logicalHeight,
        `سجل-حضور-${student.name}-${currentMonthRecord.monthNameAr}-مستر-محمد-الجزار`
      );
      showExportSuccess('تم إنشاء وتحميل ملف سجل الحضور (PDF) بنجاح.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const renderCategoryIcon = (category: ParsedScoreCard['categoryIcon']) => {
    switch (category) {
      case 'algebra':
        return <Calculator className="w-5 h-5 text-cyan-400 shrink-0" />;
      case 'geometry':
        return <Compass className="w-5 h-5 text-emerald-400 shrink-0" />;
      case 'exam':
        return <Award className="w-5 h-5 text-cyan-300 shrink-0" />;
      case 'homework':
        return <BookOpen className="w-5 h-5 text-teal-300 shrink-0" />;
      case 'attendance':
        return <CalendarCheck className="w-5 h-5 text-emerald-300 shrink-0" />;
      default:
        return <FileSpreadsheet className="w-5 h-5 text-cyan-400 shrink-0" />;
    }
  };

  return (
    <AnimatePresence mode="wait">
      {activeTab === 'choice' && (
        <motion.div
          key="view-student-hub"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.2 }}
          aria-label="بوابة بيانات الطالب"
          data-testid="student-dashboard"
          className="space-y-4 text-right"
        >
          {/* 1. بطاقة تعريف الطالب الهادئة وحالة الدفع واختيار الصفحة المطلوبة */}
          <div className="bg-slate-900/85 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-4 sm:p-6 shadow-xl space-y-5 no-print">
            {/* الصف العلوي: زر بحث جديد + شارة التوثيق */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/10">
              <button
                type="button"
                onClick={onResetSearch}
                data-testid="reset-search-btn"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-black text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-cyan-300" />
                <span>{backButtonLabel || 'بحث عن كود طالب آخر'}</span>
              </button>

              <div className="inline-flex items-center gap-1.5 text-cyan-300 text-xs font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>تم التحقق من كود الطالب بنجاح</span>
              </div>
            </div>

            {/* بيانات الطالب الأساسية وحالة الدفع */}
            <div className="bg-slate-950/65 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="space-y-2 min-w-0">
                <div className="text-xs font-bold text-cyan-300/90">بيانات الطالب المسجلة:</div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight break-words">
                  {student.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-300 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-cyan-200">
                    <GraduationCap className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>الصف {student.grade}</span>
                  </span>

                  {!hideStudentCode && student.id && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-mono-num">
                        <Hash className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>كود الطالب: {student.id}</span>
                      </span>
                    </>
                  )}

                  {student.group && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>{student.group}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* حالة الدفع للشهر السابق والشهر الحالي داخل مربع بيانات الطالب */}
              <div
                data-testid="student-payment-box"
                className="pt-3.5 border-t border-white/10 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-cyan-300">
                    <CreditCard className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>حالة سداد المصروفات الشهرية</span>
                  </div>

                  {paymentSummary?.recordedPaymentDate && (
                    <div
                      data-testid="payment-recorded-date"
                      className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-emerald-300"
                    >
                      <Calendar className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>تاريخ تسجيل الدفع:</span>
                      <span dir="ltr" className="font-mono-num font-black text-emerald-200">
                        {paymentSummary.recordedPaymentDate}
                      </span>
                    </div>
                  )}
                </div>

                {!isPaymentLoaded ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="h-[58px] rounded-xl bg-slate-900/60 border border-white/10 animate-pulse" />
                    <div className="h-[58px] rounded-xl bg-slate-900/60 border border-white/10 animate-pulse" />
                  </div>
                ) : paymentSummary ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        key: 'prev',
                        item: paymentSummary.previousMonth,
                        testId: 'payment-prev-month',
                      },
                      {
                        key: 'curr',
                        item: paymentSummary.currentMonth,
                        testId: 'payment-curr-month',
                      },
                    ].map(({ key, item, testId }) => {
                      const toneStyles: Record<
                        PaymentStatusTone,
                        { box: string; statusText: string; icon: React.ReactNode }
                      > = {
                        paid: {
                          box: 'bg-emerald-950/35 border-emerald-400/40',
                          statusText: 'text-emerald-300',
                          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
                        },
                        exempt: {
                          box: 'bg-cyan-950/35 border-cyan-400/40',
                          statusText: 'text-cyan-300',
                          icon: <Gift className="w-4 h-4 text-cyan-400 shrink-0" />,
                        },
                        pending: {
                          box: 'bg-slate-900/75 border-white/12',
                          statusText: 'text-slate-300',
                          icon: <Clock className="w-4 h-4 text-slate-400 shrink-0" />,
                        },
                        late: {
                          box: 'bg-amber-950/35 border-amber-400/45',
                          statusText: 'text-amber-300',
                          icon: <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />,
                        },
                        unpaid: {
                          box: 'bg-rose-950/40 border-rose-400/50',
                          statusText: 'text-rose-300',
                          icon: <XCircle className="w-4 h-4 text-rose-400 shrink-0" />,
                        },
                        overdue: {
                          box: 'bg-rose-950/40 border-rose-400/50',
                          statusText: 'text-rose-300',
                          icon: <XCircle className="w-4 h-4 text-rose-400 shrink-0" />,
                        },
                      };

                      const visual = toneStyles[item.status.tone];

                      return (
                        <div
                          key={key}
                          data-testid={testId}
                          className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${visual.box}`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-400 truncate">
                              {item.label}
                            </div>
                            <div
                              className={`text-xs sm:text-sm font-black mt-0.5 ${visual.statusText}`}
                            >
                              {item.status.displayText}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center justify-center">
                            {visual.icon}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs font-bold text-slate-400 py-1">
                    لم تُدرج بيانات سداد لهذا الكود في سجل الدفع حتى الآن.
                  </div>
                )}
              </div>
            </div>

            {/* اختيار الانتقال إلى صفحة النتيجة والشهادة أو صفحة سجل الحضور والغياب */}
            <div className="space-y-2.5">
              <div className="text-xs sm:text-sm font-black text-slate-200">
                اختر الصفحة المطلوب الدخول إليها:
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="select-view-grades"
                  onClick={() => navigateSubView('grades')}
                  className="p-3.5 sm:p-4 rounded-2xl border text-right transition-all cursor-pointer flex items-center justify-between gap-3 bg-slate-950/70 hover:bg-gradient-to-l hover:from-cyan-500/15 hover:to-slate-950 border-white/10 hover:border-cyan-400/50 shadow-sm hover:shadow-lg"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border bg-cyan-500/15 text-cyan-300 border-cyan-400/30">
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-black text-white">
                        عرض النتيجة والشهادة
                      </div>
                      <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                        درجات الاختبارات · التقدير العام · طباعة PDF
                      </div>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-lg text-xs font-black whitespace-nowrap shrink-0 bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                    عرض النتيجة ←
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="select-view-attendance"
                  onClick={() => navigateSubView('attendance')}
                  className="p-3.5 sm:p-4 rounded-2xl border text-right transition-all cursor-pointer flex items-center justify-between gap-3 bg-slate-950/70 hover:bg-gradient-to-l hover:from-emerald-500/15 hover:to-slate-950 border-white/10 hover:border-emerald-400/50 shadow-sm hover:shadow-lg"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border bg-emerald-500/15 text-emerald-300 border-emerald-400/30">
                      <CalendarCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-black text-white">
                        عرض سجل الحضور والغياب
                      </div>
                      <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                        تحليل الحضور الشهري · جدول الحصص · طباعة PDF
                      </div>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-lg text-xs font-black whitespace-nowrap shrink-0 bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                    عرض الحضور ←
                  </span>
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {activeTab === 'grades' && (
        <motion.div
          key="page-grades-dedicated"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.2 }}
          data-testid="dedicated-grades-page"
          aria-label="صفحة النتيجة والشهادة"
          className="space-y-4 text-right"
        >
          {/* شريط التنقل العلوي لصفحة النتيجة المستقلة */}
          <div className="bg-slate-900/90 backdrop-blur-xl border border-cyan-400/30 rounded-2xl p-3 sm:p-4 shadow-lg flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 no-print">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <button
                type="button"
                data-testid="back-to-student-hub-btn"
                onClick={() => navigateSubView('choice')}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-black text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4 text-cyan-300 shrink-0" />
                <span>العودة لبيانات الطالب</span>
              </button>

              <button
                type="button"
                data-testid="switch-to-attendance-btn"
                onClick={() => navigateSubView('attendance')}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-black text-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <CalendarCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>الانتقال لسجل الحضور</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCertificateImage}
                disabled={isExportingImage || isExportingPdf}
                data-testid="download-certificate-btn"
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-cyan-400/35 text-cyan-200 font-black text-xs transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>{isExportingImage ? 'جاري التجهيز...' : 'تنزيل الشهادة كصورة'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCertificatePdf}
                disabled={isExportingPdf || isExportingImage}
                data-testid="print-certificate-btn"
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-gradient-to-l from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                <span>{isExportingPdf ? 'جاري إنشاء PDF...' : 'تحميل الشهادة (PDF)'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPaperFallback}
                title="طباعة مباشرة بالطابعة"
                aria-label="طباعة مباشرة بالطابعة"
                className="hidden sm:inline-flex items-center justify-center p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 transition-all cursor-pointer shrink-0"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {exportStatusBanner && (
            <div
              data-testid="pdf-export-success-banner"
              className="bg-emerald-950/80 border border-emerald-400/45 text-emerald-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg no-print"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{exportStatusBanner}</span>
            </div>
          )}

          {/* بطاقة الشهادة المنسقة والهادئة */}
          <div
            id="printable-certificate"
            className="print-certificate-frame bg-slate-900/85 backdrop-blur-2xl border border-cyan-400/30 rounded-3xl overflow-hidden shadow-2xl"
          >
            {/* 1. هيدر الشهادة */}
            <div className="bg-gradient-to-l from-cyan-500/15 via-teal-500/10 to-slate-950/85 border-b border-white/10 p-5 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-right">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-cyan-400/75 ring-4 ring-cyan-400/15 bg-slate-950 p-1 shadow-xl overflow-hidden shrink-0">
                  {!avatarError ? (
                    <img
                      src={TEACHER_AVATAR_URL}
                      alt="مستر محمد الجزار"
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover object-top rounded-xl"
                    />
                  ) : (
                    <User className="w-10 h-10 text-cyan-400 m-auto" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-cyan-300 text-xs font-black">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>منصة المتفوقين في الرياضيات — شهادة تقييم مستوى الطالب</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    مستر محمد الجزار
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-slate-300">
                    خبير تدريس مادة الرياضيات للمراحل الابتدائية والإعدادية والثانوية
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center sm:items-end gap-1.5 shrink-0">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-black">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>شهادة معتمدة وموثقة</span>
                </div>
                <div className="text-[11px] text-slate-300 font-bold">
                  تاريخ الإصدار: {issueDateFormatted}
                </div>
                <div dir="ltr" className="text-xs font-black text-cyan-300 font-mono-num">
                  {TEACHER_PHONE_LOCAL}
                </div>
              </div>
            </div>

            {/* جسم الشهادة الرئيسي */}
            <div className="p-5 sm:p-7 space-y-6">
              {/* 2. بيانات الطالب والنسبة المئوية الكلية */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 bg-slate-950/65 border border-white/10 rounded-2xl p-5 items-center">
                <div className="md:col-span-7 space-y-3 text-center sm:text-right">
                  <div className="text-xs font-black text-cyan-300">
                    تُمنح هذه الشهادة للطالب / الطالبة:
                  </div>

                  <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    {student.name}
                  </h3>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1 text-xs font-black">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200">
                      <GraduationCap className="w-4 h-4 text-cyan-300" />
                      <span>الصف {student.grade}</span>
                    </span>

                    {honorRank && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                        <Award className="w-4 h-4 text-cyan-300" />
                        <span>🏆 المركز #{honorRank} في لوحة الشرف</span>
                      </span>
                    )}

                    {!hideStudentCode && student.id && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                        <Hash className="w-3.5 h-3.5 text-emerald-400" />
                        <span>كود الطالب: {student.id}</span>
                      </span>
                    )}

                    {student.group && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-200 font-bold">
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{student.group}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* دائرة النسبة المئوية والتقدير العام */}
                <div className="md:col-span-5 flex items-center justify-center sm:justify-end gap-4 pt-4 md:pt-0 border-t md:border-t-0 md:border-r border-white/10 md:pr-5">
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke="rgba(148,163,184,0.18)"
                        strokeWidth="9"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke={gaugeStrokeColor}
                        strokeWidth="9"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{
                          transition: 'stroke-dashoffset 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span
                        data-testid="overall-percentage"
                        dir="ltr"
                        className="text-xl sm:text-2xl font-black text-white font-mono-num"
                      >
                        {overallPercentage}%
                      </span>
                      <span className="text-[10px] font-bold text-cyan-300">النسبة الكلية</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-right">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-xs font-black">
                      <span>التقدير العام: {badge.gradeLabel}</span>
                    </div>
                    <p
                      data-testid="student-badge-title"
                      className="text-sm sm:text-base font-black text-white"
                    >
                      {badge.title}
                    </p>
                    <p className="text-xs font-bold text-slate-300">
                      {totalMax > 0 ? (
                        <>
                          المجموع الكلي:{' '}
                          <span dir="ltr" className="text-emerald-300 font-black font-mono-num">
                            {totalEarned} / {totalMax}
                          </span>
                        </>
                      ) : (
                        <>
                          التقييمات المرصودة:{' '}
                          <span className="text-emerald-300 font-black">
                            {parsedCards.length} تقييم
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2.5. مؤشر تطور مستوى الطالب والتحليل الذكي وخطة التطوير */}
              <StudentProgressChart parsedCards={parsedCards} />
              <StudentInsightsCard student={student} summary={summary} />

              {/* 3. تفاصيل درجات الاختبارات والتقييمات */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm sm:text-base font-black text-cyan-300 flex items-center gap-2">
                    <Award className="w-4 h-4 text-cyan-400" />
                    <span>بيان درجات الاختبارات والتقييمات المسجلة</span>
                  </h3>
                  <span className="text-xs text-slate-300 font-bold">
                    عدد التقييمات: {parsedCards.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {parsedCards.map((card, idx) => {
                    const barColor = card.isPending
                      ? 'bg-slate-700'
                      : card.level === 'excellent'
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                        : card.level === 'good'
                          ? 'bg-gradient-to-r from-cyan-400 to-sky-400'
                          : 'bg-gradient-to-r from-rose-500 to-amber-400';

                    const scoreTextColor = card.isPending
                      ? 'text-slate-400'
                      : card.level === 'excellent'
                        ? 'text-emerald-300'
                        : card.level === 'good'
                          ? 'text-cyan-300'
                          : 'text-rose-300';

                    return (
                      <div
                        key={`${card.title}-${idx}`}
                        data-testid="score-card"
                        className={`${
                          parsedCards.length === 1 ? 'sm:col-span-2' : ''
                        } bg-slate-950/75 border border-white/10 hover:border-cyan-400/30 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors overflow-hidden`}
                      >
                        {card.isTextValue ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="p-2 rounded-xl bg-slate-900 border border-white/10 shrink-0">
                                  {renderCategoryIcon(card.categoryIcon)}
                                </div>
                                <h4 className="text-sm sm:text-base font-black text-white leading-snug break-words">
                                  {card.cleanTitle}
                                </h4>
                              </div>

                              <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[11px] font-black whitespace-nowrap shrink-0">
                                {card.levelLabel}
                              </span>
                            </div>

                            <div
                              dir="rtl"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-emerald-400/30 text-emerald-300 text-xs sm:text-sm font-black leading-relaxed break-words text-right"
                            >
                              {card.rawValue}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="p-2 rounded-xl bg-slate-900 border border-white/10 shrink-0">
                                  {renderCategoryIcon(card.categoryIcon)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h4 className="text-sm sm:text-base font-black text-white leading-snug break-words">
                                    {card.cleanTitle}
                                  </h4>
                                  <span className="text-[11px] font-bold text-slate-300 inline-flex items-center gap-1 mt-0.5">
                                    <CheckCircle2
                                      className={`w-3 h-3 shrink-0 ${
                                        card.isPending ? 'text-slate-400' : 'text-emerald-400'
                                      }`}
                                    />
                                    <span>المستوى: {card.levelLabel}</span>
                                  </span>
                                </div>
                              </div>

                              <div className="text-left shrink-0 bg-slate-900/85 border border-white/10 px-3 py-1.5 rounded-xl">
                                <div
                                  dir="ltr"
                                  className={`text-sm sm:text-base font-black font-mono-num whitespace-nowrap ${scoreTextColor}`}
                                >
                                  {card.rawValue}
                                </div>
                                {!card.isAttendanceOrPercentageOnly && !card.isPending && (
                                  <div
                                    dir="ltr"
                                    className="text-[10px] font-bold text-slate-400 font-mono-num whitespace-nowrap text-center"
                                  >
                                    {card.percentage}%
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${card.isPending ? 0 : card.percentage}%` }}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. ملاحظات الشيت */}
              {student.note && (
                <div
                  data-testid="teacher-note"
                  className="bg-gradient-to-l from-cyan-500/10 via-teal-500/5 to-slate-950/60 border border-cyan-400/25 p-4 sm:p-5 rounded-2xl space-y-2 overflow-hidden"
                >
                  <div className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>ملاحظات مسجلة:</span>
                  </div>
                  <div className="space-y-1.5">
                    {student.note
                      .split(
                        /\n+|\|+|[.؛]\s*(?=(?:السبت|الأحد|الاحد|الإثنين|الاثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه|\d{1,2}[/-]\d{1,2}))/
                      )
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, i) => (
                        <p
                          key={i}
                          className="text-xs sm:text-base text-white font-bold leading-relaxed break-words"
                        >
                          {i === 0 && student.note.indexOf('\n') === -1 ? `«${line}»` : `• ${line}`}
                        </p>
                      ))}
                  </div>
                </div>
              )}

              {/* 5. تذييل الشهادة الرسمي */}
              <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold text-slate-300">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>شهادة مستخرجة ومعتمدة من منصة مستر محمد الجزار للرياضيات</span>
                </div>

                <div className="flex items-center gap-4">
                  <span dir="ltr" className="text-xs font-black text-cyan-300 font-mono-num">
                    {TEACHER_PHONE_LOCAL}
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="text-xs font-black text-white">
                    إشراف واعتماد: مستر محمد الجزار
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* أزرار الطباعة والتنزيل أسفل الشهادة */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 no-print">
            <button
              type="button"
              onClick={handleDownloadCertificateImage}
              disabled={isExportingImage || isExportingPdf}
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-cyan-400/35 hover:border-cyan-400 text-cyan-200 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-5 h-5 text-cyan-300 shrink-0" />
              <span>{isExportingImage ? 'جاري التحميل...' : 'تنزيل الشهادة كصورة'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCertificatePdf}
              disabled={isExportingPdf || isExportingImage}
              data-testid="download-certificate-pdf-bottom-btn"
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-l from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-5 h-5 stroke-[2.5] shrink-0" />
              <span>{isExportingPdf ? 'جاري تجهيز ملف PDF...' : 'تحميل الشهادة (PDF)'}</span>
            </button>

            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="student-whatsapp-link"
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-emerald-400/35 hover:border-emerald-400 text-emerald-200 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all"
            >
              <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>تواصل مع مستر محمد الجزار</span>
            </a>
          </div>
        </motion.div>
      )}

      {activeTab === 'attendance' && (
        <motion.div
          key="page-attendance-dedicated"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.2 }}
          data-testid="dedicated-attendance-page"
          aria-label="صفحة سجل الحضور والغياب"
          className="space-y-4 text-right"
        >
          {/* شريط التنقل العلوي لصفحة الحضور والغياب المستقلة */}
          <div className="bg-slate-900/90 backdrop-blur-xl border border-emerald-400/30 rounded-2xl p-3 sm:p-4 shadow-lg flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 no-print">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <button
                type="button"
                data-testid="back-to-student-hub-btn"
                onClick={() => navigateSubView('choice')}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-black text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <ArrowRight className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>العودة لبيانات الطالب</span>
              </button>

              <button
                type="button"
                data-testid="switch-to-grades-btn"
                onClick={() => navigateSubView('grades')}
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 font-black text-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>عرض النتيجة والشهادة</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadAttendanceImage}
                disabled={isExportingImage || isExportingPdf || !currentMonthRecord}
                data-testid="download-attendance-btn"
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-cyan-400/35 text-cyan-200 font-black text-xs transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>{isExportingImage ? 'جاري التجهيز...' : 'تنزيل الحضور كصورة'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAttendancePdf}
                disabled={isExportingPdf || isExportingImage || !currentMonthRecord}
                data-testid="print-attendance-btn"
                className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-2 rounded-xl bg-gradient-to-l from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
                <span>{isExportingPdf ? 'جاري إنشاء PDF...' : 'تحميل سجل الحضور (PDF)'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPaperFallback}
                title="طباعة مباشرة بالطابعة"
                aria-label="طباعة مباشرة بالطابعة"
                className="hidden sm:inline-flex items-center justify-center p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 transition-all cursor-pointer shrink-0"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {exportStatusBanner && (
            <div
              data-testid="pdf-export-success-banner"
              className="bg-emerald-950/80 border border-emerald-400/45 text-emerald-200 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg no-print"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{exportStatusBanner}</span>
            </div>
          )}

          {/* شريط مؤشرات الالتزام التراكمي + تبويبة اختيار الشهر المنسدلة */}
          <div
            data-testid="attendance-term-insights"
            className="relative z-20 bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-xl no-print"
          >
            {/* شريط الهوية والتحديث */}
            <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-white/10">
              <div className="font-black text-white flex flex-wrap items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{student.name}</span>
                <span className="text-slate-600">·</span>
                <span className="text-cyan-300">الصف {student.grade}</span>
              </div>

              {attendanceData && (
                <div className="text-slate-400 font-bold flex flex-wrap items-center gap-2">
                  <span>أيام الحصص: {attendanceData.scheduleDaysLabel}</span>
                  {attendanceData.lastUpdatedDate && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span>
                        آخر تحديث:{' '}
                        <span dir="ltr" className="font-mono-num text-slate-200">
                          {attendanceData.lastUpdatedDate}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* الإحصائيات التراكمية بفواصل معمارية هادئة (بدون صناديق متكررة) */}
            {attendanceData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-white/10 border-b border-white/10">
                <div className="px-4 py-3 text-right">
                  <div className="text-[11px] font-bold text-slate-400">سلسلة الالتزام الحالية</div>
                  <div className="text-sm sm:text-base font-black text-emerald-300 font-mono-num mt-0.5 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{formatArabicSessionCount(attendanceData.consecutivePresentStreak, true)}</span>
                  </div>
                </div>

                <div className="px-4 py-3 text-right">
                  <div className="text-[11px] font-bold text-slate-400">إجمالي الحضور التراكمي</div>
                  <div className="text-sm sm:text-base font-black text-cyan-300 font-mono-num mt-0.5">
                    {attendanceData.totalRecordedPresent} /{' '}
                    {formatArabicSessionCount(attendanceData.totalRecordedSessions)}
                  </div>
                </div>

                <div className="px-4 py-3 text-right">
                  <div className="text-[11px] font-bold text-slate-400">إجمالي الغياب</div>
                  <div
                    className={`text-sm sm:text-base font-black font-mono-num mt-0.5 ${
                      attendanceData.totalRecordedAbsent > 0 ? 'text-rose-300' : 'text-slate-200'
                    }`}
                  >
                    {formatArabicSessionCount(attendanceData.totalRecordedAbsent)}
                  </div>
                </div>

                <div className="px-4 py-3 text-right">
                  <div className="text-[11px] font-bold text-slate-400">نسبة الالتزام العامة</div>
                  <div
                    dir="ltr"
                    className="text-sm sm:text-base font-black text-white font-mono-num mt-0.5 text-right sm:text-left"
                  >
                    {attendanceData.overallTermAttendancePercentage}%
                  </div>
                </div>
              </div>
            )}

            {/* شريط تبويبة اختيار الشهر (قائمة منسدلة أنيقة + أزرار التنقل السريع بين الشهور) */}
            <div className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-950/35 rounded-b-2xl">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-200 whitespace-nowrap shrink-0">
                <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>سجل حضور الشهر:</span>
                <span className="text-[11px] font-bold text-slate-400 hidden lg:inline">
                  · اختر أي شهر من القائمة
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto" ref={monthDropdownRef}>
                {/* زر الشهر السابق */}
                <button
                  type="button"
                  data-testid="month-prev-btn"
                  aria-label="الشهر السابق"
                  disabled={
                    (attendanceData?.availableMonths || ACADEMIC_MONTHS_ORDER).indexOf(
                      selectedMonth
                    ) <= 0
                  }
                  onClick={() => handleStepMonth(-1)}
                  className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 hover:border-cyan-400/40 text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {/* تبويبة القائمة المنسدلة للشهر */}
                <div className="relative flex-1 sm:flex-initial sm:min-w-[260px]">
                  <button
                    type="button"
                    data-testid="month-dropdown-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={isMonthMenuOpen}
                    onClick={() => setIsMonthMenuOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                      isMonthMenuOpen
                        ? 'bg-slate-900 border-cyan-400 text-white shadow-[0_0_0_2px_rgba(34,211,238,0.18)]'
                        : 'bg-slate-950/85 hover:bg-slate-900 border-cyan-400/35 text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs sm:text-sm font-black text-white truncate">
                        شهر {selectedMonth} ({ARABIC_MONTH_NAMES[selectedMonth]})
                      </span>
                      {selectedMonth === (attendanceData?.currentMonthNumber || 11) ? (
                        <span className="text-[11px] font-black text-cyan-300 whitespace-nowrap shrink-0">
                          · الحالي
                        </span>
                      ) : currentMonthRecord?.absentCount ? (
                        <span className="text-[11px] font-black text-rose-300 whitespace-nowrap shrink-0">
                          · غياب {currentMonthRecord.absentCount}
                        </span>
                      ) : currentMonthRecord?.hasSheetRecords ? (
                        <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap shrink-0">
                          · مسجل
                        </span>
                      ) : null}
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 text-cyan-300 shrink-0 transition-transform duration-200 ${
                        isMonthMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isMonthMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="قائمة الشهور الدراسية"
                      data-testid="month-dropdown-menu"
                      className="absolute left-0 right-0 mt-2 z-50 bg-slate-950/98 backdrop-blur-2xl border border-cyan-400/35 rounded-2xl shadow-2xl p-1.5 max-h-72 overflow-y-auto space-y-1"
                    >
                      {(attendanceData?.availableMonths || ACADEMIC_MONTHS_ORDER).map((mNum) => {
                        const isSelected = selectedMonth === mNum;
                        const isCurrentCalendarMonth =
                          mNum === (attendanceData?.currentMonthNumber || 11);
                        const mStats = attendanceData?.months?.[mNum];
                        const hasAbsences = Boolean(mStats && mStats.absentCount > 0);
                        const hasRecords = Boolean(mStats && mStats.hasSheetRecords);

                        return (
                          <button
                            key={mNum}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            data-testid={`attendance-month-btn-${mNum}`}
                            onClick={() => handleSelectMonth(mNum)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-right transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-cyan-500/20 border border-cyan-400/50 text-white font-black'
                                : 'hover:bg-white/5 border border-transparent text-slate-200 font-bold'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-4 flex items-center justify-center shrink-0">
                                {isSelected && <Check className="w-3.5 h-3.5 text-cyan-300" />}
                              </span>
                              <span className="text-xs sm:text-sm whitespace-nowrap">
                                شهر {mNum} ({ARABIC_MONTH_NAMES[mNum]})
                              </span>
                            </div>

                            <span
                              className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                hasAbsences
                                  ? 'text-rose-300'
                                  : isCurrentCalendarMonth
                                    ? 'text-cyan-300'
                                    : hasRecords
                                      ? 'text-emerald-300'
                                      : 'text-slate-500'
                              }`}
                            >
                              {hasAbsences
                                ? `غياب (${mStats!.absentCount})`
                                : isCurrentCalendarMonth
                                  ? 'الشهر الحالي'
                                  : hasRecords
                                    ? `${mStats!.presentCount} / ${mStats!.recordedCount} حصة`
                                    : 'غير مسجل'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* زر الشهر التالي */}
                <button
                  type="button"
                  data-testid="month-next-btn"
                  aria-label="الشهر التالي"
                  disabled={
                    (attendanceData?.availableMonths || ACADEMIC_MONTHS_ORDER).indexOf(
                      selectedMonth
                    ) >=
                    (attendanceData?.availableMonths || ACADEMIC_MONTHS_ORDER).length - 1
                  }
                  onClick={() => handleStepMonth(1)}
                  className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 hover:border-cyan-400/40 text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* وثيقة سجل الحضور الشهري القابلة للطباعة كـ PDF */}
          {currentMonthRecord && (
            <div
              id="printable-attendance"
              className="print-certificate-frame bg-slate-900/90 backdrop-blur-2xl border border-white/12 rounded-3xl overflow-hidden shadow-2xl"
            >
              {/* خط علوي زخرفي هادئ للوثيقة */}
              <div className="h-1 w-full bg-gradient-to-l from-cyan-400 via-teal-400 to-emerald-400" />

              {/* هيدر بيان الحضور (يظهر في الشاشة وفي طباعة PDF) */}
              <div className="bg-gradient-to-l from-slate-950 via-slate-900/95 to-emerald-950/25 border-b border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-right">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl border-2 border-cyan-400/65 bg-slate-950 p-0.5 shadow-lg overflow-hidden shrink-0">
                    {!avatarError ? (
                      <img
                        src={TEACHER_AVATAR_URL}
                        alt="مستر محمد الجزار"
                        onError={() => setAvatarError(true)}
                        className="w-full h-full object-cover object-top rounded-xl"
                      />
                    ) : (
                      <User className="w-8 h-8 text-cyan-400 m-auto" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] sm:text-xs font-black text-cyan-300">
                      منصة مستر محمد الجزار — بيان متابعة الحضور والغياب الشهري
                    </div>
                    <h3 className="text-lg sm:text-2xl font-black text-white tracking-tight">
                      {student.name} — الصف {student.grade}
                    </h3>
                    <div className="text-xs font-bold text-slate-300 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span>{currentMonthRecord.monthDisplayTitle}</span>
                      {attendanceData?.scheduleDaysLabel && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>أيام الحصص: {attendanceData.scheduleDaysLabel}</span>
                        </>
                      )}
                      {!hideStudentCode && student.id && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono-num text-emerald-300">
                            كود الطالب: {student.id}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-center sm:items-end gap-1.5 shrink-0">
                  <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs sm:text-sm font-black">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{currentMonthRecord.commitmentBadge}</span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    تاريخ البيان: {issueDateFormatted}
                  </span>
                </div>
              </div>

              {/* جسم سجل الحضور الشهري */}
              <div className="p-5 sm:p-6 space-y-6">
                {/* شريط الملخص الشهري الموحّد بفواصل معمارية */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-white/10 bg-slate-950/55 border border-white/10 rounded-2xl overflow-hidden">
                  <div className="p-3.5 text-center">
                    <div className="text-[11px] font-bold text-slate-400">الشهر الدراسي</div>
                    <div
                      data-testid="attendance-month-title"
                      className="text-sm sm:text-base font-black text-cyan-300 mt-1"
                    >
                      {currentMonthRecord.monthDisplayTitle}
                    </div>
                  </div>

                  <div className="p-3.5 text-center">
                    <div className="text-[11px] font-bold text-slate-400">مرات الحضور</div>
                    <div className="text-sm sm:text-base font-black text-emerald-300 font-mono-num mt-1">
                      {formatArabicSessionCount(currentMonthRecord.presentCount)}
                    </div>
                  </div>

                  <div className="p-3.5 text-center">
                    <div className="text-[11px] font-bold text-slate-400">مرات الغياب</div>
                    <div
                      className={`text-sm sm:text-base font-black font-mono-num mt-1 ${
                        currentMonthRecord.absentCount > 0 ? 'text-rose-300' : 'text-slate-300'
                      }`}
                    >
                      {formatArabicSessionCount(currentMonthRecord.absentCount)}
                    </div>
                  </div>

                  <div className="p-3.5 text-center space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-400">نسبة حضور الشهر</div>
                    <div
                      dir="ltr"
                      className="text-sm sm:text-base font-black text-white font-mono-num"
                    >
                      {currentMonthRecord.recordedCount > 0
                        ? `${currentMonthRecord.attendancePercentage}%`
                        : '—'}
                    </div>
                    {currentMonthRecord.recordedCount > 0 && (
                      <div className="w-24 mx-auto h-1 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            currentMonthRecord.attendancePercentage >= 85
                              ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                              : currentMonthRecord.attendancePercentage >= 65
                                ? 'bg-amber-400'
                                : 'bg-rose-400'
                          }`}
                          style={{ width: `${currentMonthRecord.attendancePercentage}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {!currentMonthRecord.hasSheetRecords && currentMonthRecord.recordedCount === 0 && (
                  <div
                    data-testid="attendance-unrecorded-month-notice"
                    className="bg-slate-950/60 border border-white/10 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold text-slate-300 flex items-center gap-2.5"
                  >
                    <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>
                      لم تُسجّل حصص {currentMonthRecord.monthDisplayTitle} في سجل الحضور الإلكتروني بعد، وتظهر تواريخ المواعيد المجدولة فقط.
                    </span>
                  </div>
                )}

                {/* المسار الزمني المتصل للحصص (Connected Visual Stepper Timeline) */}
                {(() => {
                  const totalSessions = currentMonthRecord.sessions.length;
                  const resolvedCount = currentMonthRecord.sessions.filter(
                    (s) => s.status !== 'upcoming'
                  ).length;
                  const cancelledCount = currentMonthRecord.cancelledCount || 0;
                  const singleRowOnDesktop = totalSessions <= 10;

                  return (
                    <div data-testid="attendance-timeline-bar" className="space-y-3.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-white text-xs sm:text-sm">
                            المسار الزمني لحصص {currentMonthRecord.monthNameAr}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="text-[11px] font-bold text-cyan-300 font-mono-num">
                            مكتمل {currentMonthRecord.recordedCount} من{' '}
                            {Math.max(0, totalSessions - cancelledCount)} حصص
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-400">
                          <span className="inline-flex items-center gap-1.5 text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            حضر
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-rose-300">
                            <XCircle className="w-3.5 h-3.5" />
                            غاب
                          </span>
                          {cancelledCount > 0 && (
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <Ban className="w-3.5 h-3.5" />
                              ملغاة
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5 text-slate-400">
                            <Clock className="w-3.5 h-3.5" />
                            قادمة
                          </span>
                        </div>
                      </div>

                      {/* خط المسار المتصل */}
                      <div className="relative bg-slate-950/55 border border-white/10 rounded-2xl px-3 sm:px-5 py-4">
                        {/* السكة الأفقية المتصلة على الشاشات المتوسطة والكبيرة (تظهر عند صف واحد متناسق حتى 10 حصص) */}
                        {singleRowOnDesktop && (
                          <>
                            <div
                              aria-hidden="true"
                              className="hidden sm:block absolute top-[34px] left-10 right-10 h-0.5 bg-slate-800"
                            />
                            <div
                              aria-hidden="true"
                              className="hidden sm:block absolute top-[34px] right-10 h-0.5 bg-gradient-to-l from-emerald-400 to-cyan-400 transition-all duration-500"
                              style={{
                                width:
                                  totalSessions > 1 && resolvedCount > 0
                                    ? `calc(${Math.min(
                                        100,
                                        Math.round(((resolvedCount - 0.5) / totalSessions) * 100)
                                      )}% - 20px)`
                                    : '0%',
                              }}
                            />
                          </>
                        )}

                        <div
                          className={`relative z-10 grid grid-cols-4 gap-y-4 gap-x-2 ${
                            singleRowOnDesktop
                              ? 'sm:flex sm:items-start sm:justify-between'
                              : 'sm:grid-cols-6'
                          }`}
                        >
                          {currentMonthRecord.sessions.map((sess) => {
                            const isSelectedNode = highlightedSessionIndex === sess.sessionIndex;
                            const nodeRing =
                              sess.status === 'present'
                                ? 'bg-emerald-950 border-emerald-400 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.22)]'
                                : sess.status === 'absent'
                                  ? 'bg-rose-950 border-rose-400 text-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.22)]'
                                  : sess.status === 'late'
                                    ? 'bg-amber-950 border-amber-400 text-amber-300'
                                    : sess.status === 'excused'
                                      ? 'bg-cyan-950 border-cyan-400 text-cyan-300'
                                      : sess.status === 'cancelled'
                                        ? 'bg-slate-900 border-slate-500/70 border-dashed text-slate-300'
                                        : 'bg-slate-900 border-white/15 text-slate-400';

                            return (
                              <button
                                key={`tl-${sess.sessionIndex}-${sess.isoDate}`}
                                type="button"
                                data-testid={`timeline-step-${sess.sessionIndex}`}
                                title={sess.detailNote ? `${sess.fullSentenceAr} — ${sess.detailNote}` : sess.fullSentenceAr}
                                onClick={() => {
                                  setSessionFilter('all');
                                  setHighlightedSessionIndex((prev) =>
                                    prev === sess.sessionIndex ? null : sess.sessionIndex
                                  );
                                }}
                                className="group flex flex-col items-center text-center gap-1.5 cursor-pointer focus-visible:outline-none sm:flex-1 sm:min-w-0"
                              >
                                <span
                                  className={`relative w-9 h-9 rounded-xl border-2 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${nodeRing} ${
                                    isSelectedNode
                                      ? 'ring-2 ring-cyan-300 ring-offset-2 ring-offset-slate-950 scale-105'
                                      : ''
                                  }`}
                                >
                                  {sess.status === 'present' && (
                                    <CheckCircle2 className="w-4 h-4 stroke-[2.4]" />
                                  )}
                                  {sess.status === 'absent' && (
                                    <XCircle className="w-4 h-4 stroke-[2.4]" />
                                  )}
                                  {sess.status === 'late' && <Clock className="w-4 h-4 stroke-[2.4]" />}
                                  {sess.status === 'excused' && (
                                    <ShieldCheck className="w-4 h-4 stroke-[2.4]" />
                                  )}
                                  {sess.status === 'cancelled' && (
                                    <Ban className="w-4 h-4 stroke-[2.2]" />
                                  )}
                                  {sess.status === 'upcoming' && (
                                    <span className="text-xs font-black font-mono-num">
                                      {sess.sessionIndex}
                                    </span>
                                  )}
                                  {sess.isExtra && (
                                    <span
                                      aria-label="حصة إضافية"
                                      className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-cyan-400 border border-slate-950"
                                    />
                                  )}
                                </span>

                                <div className="leading-tight">
                                  <div
                                    dir="ltr"
                                    className={`text-[11px] font-black font-mono-num ${
                                      sess.status === 'upcoming' || sess.status === 'cancelled'
                                        ? 'text-slate-400'
                                        : 'text-white'
                                    }`}
                                  >
                                    {sess.shortDate}
                                  </div>
                                  <div className="text-[10px] font-bold text-slate-400">
                                    {sess.dayNameAr}
                                  </div>
                                  {sess.isExtra && (
                                    <div className="text-[9px] font-black text-cyan-300 mt-0.5">
                                      إضافية
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* تنبيه مواعيد الغياب المسجلة في هذا الشهر إن وجدت */}
                {missedSessionsInMonth.length > 0 && (
                  <div
                    data-testid="attendance-absence-alert"
                    className="bg-rose-950/35 border border-rose-400/40 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5 text-xs sm:text-sm font-bold text-rose-100">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-black text-rose-200">أيام الغياب المسجلة: </span>
                        <span>
                          {missedSessionsInMonth
                            .map((s) => `${s.dayNameAr} ${s.shortDate}`)
                            .join(' · ')}
                        </span>
                      </div>
                    </div>

                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-black text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0 underline underline-offset-4 no-print"
                    >
                      إرسال عذر عبر واتساب ←
                    </a>
                  </div>
                )}

                {/* شبكة تفاصيل الحصص باليوم والتاريخ + أزرار الفلترة */}
                <div className="space-y-3.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                      <CalendarCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>
                        تفاصيل حصص {currentMonthRecord.monthDisplayTitle} باليوم والتاريخ
                      </span>
                    </h4>

                    {/* فلاتر عرض الحصص */}
                    <div
                      role="group"
                      aria-label="تصفية حصص الشهر"
                      className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-950/85 border border-white/10 rounded-xl no-print"
                    >
                      {(
                        [
                          { id: 'all', label: `الكل (${currentMonthRecord.sessions.length})` },
                          {
                            id: 'present',
                            label: `الحضور (${
                              currentMonthRecord.presentCount +
                              currentMonthRecord.excusedCount +
                              currentMonthRecord.lateCount
                            })`,
                          },
                          { id: 'absent', label: `الغياب (${currentMonthRecord.absentCount})` },
                          ...(currentMonthRecord.cancelledCount
                            ? [
                                {
                                  id: 'cancelled' as const,
                                  label: `ملغاة (${currentMonthRecord.cancelledCount})`,
                                },
                              ]
                            : []),
                          {
                            id: 'upcoming',
                            label: `القادمة (${currentMonthRecord.upcomingCount})`,
                          },
                        ] as const
                      ).map((tab) => {
                        const isActive = sessionFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            data-testid={`attendance-filter-${tab.id}`}
                            onClick={() => {
                              setSessionFilter(tab.id);
                              setHighlightedSessionIndex(null);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-cyan-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {filteredSessions.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {filteredSessions.map((sess) => {
                        const isPresent = sess.status === 'present';
                        const isAbsent = sess.status === 'absent';
                        const isLate = sess.status === 'late';
                        const isExcused = sess.status === 'excused';
                        const isCancelled = sess.status === 'cancelled';
                        const isHighlighted = highlightedSessionIndex === sess.sessionIndex;

                        const cardSurface = isPresent
                          ? sess.isExtra
                            ? 'bg-cyan-950/25 border-cyan-400/45 hover:border-cyan-300/70'
                            : 'bg-emerald-950/20 border-emerald-400/30 hover:border-emerald-400/55'
                          : isAbsent
                            ? 'bg-rose-950/30 border-rose-400/45 hover:border-rose-400/65'
                            : isLate
                              ? 'bg-amber-950/25 border-amber-400/35'
                              : isExcused
                                ? 'bg-cyan-950/25 border-cyan-400/35'
                                : isCancelled
                                  ? 'bg-slate-900/65 border-slate-500/35'
                                  : 'bg-slate-950/50 border-white/10';

                        const statusColor = isPresent
                          ? 'text-emerald-300'
                          : isAbsent
                            ? 'text-rose-300'
                            : isLate
                              ? 'text-amber-300'
                              : isExcused
                                ? 'text-cyan-300'
                                : isCancelled
                                  ? 'text-slate-300'
                                  : 'text-slate-400';

                        const accentStrip = isPresent
                          ? sess.isExtra
                            ? 'bg-cyan-400/80'
                            : 'bg-emerald-400/75'
                          : isAbsent
                            ? 'bg-rose-400/80'
                            : isLate
                              ? 'bg-amber-400/75'
                              : isExcused
                                ? 'bg-cyan-400/75'
                                : isCancelled
                                  ? 'bg-slate-500/65'
                                  : 'bg-slate-800';

                        const subCaption = isPresent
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

                        return (
                          <div
                            key={`${sess.sessionIndex}-${sess.isoDate}`}
                            data-testid="attendance-session-box"
                            className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-all ${cardSurface} ${
                              isHighlighted
                                ? 'ring-2 ring-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.18)]'
                                : ''
                            }`}
                          >
                            <div className="p-3.5 space-y-2.5">
                              {/* الصف العلوي: عنوان الحصة + حالة الحضور */}
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span
                                  className={`font-bold truncate ${
                                    sess.isExtra ? 'text-cyan-300' : 'text-slate-400'
                                  }`}
                                >
                                  {sess.sessionTitle}
                                </span>
                                <span
                                  className={`font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${statusColor}`}
                                >
                                  {isPresent && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                  {isAbsent && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                                  {isLate && <Clock className="w-3.5 h-3.5 shrink-0" />}
                                  {isExcused && <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
                                  {isCancelled && <Ban className="w-3.5 h-3.5 shrink-0" />}
                                  {!isPresent && !isAbsent && !isLate && !isExcused && !isCancelled && (
                                    <Clock className="w-3 h-3 shrink-0 opacity-75" />
                                  )}
                                  <span>{sess.statusLabelAr}</span>
                                </span>
                              </div>

                              {/* التاريخ واليوم بوضوح وتباين عالٍ */}
                              <div>
                                <div className="text-sm sm:text-base font-black text-white tracking-tight flex items-center gap-1.5">
                                  <span>{sess.dayNameAr}</span>
                                  <span className="text-slate-600">·</span>
                                  <span dir="ltr" className="font-mono-num text-cyan-200">
                                    {sess.shortDate}
                                  </span>
                                </div>
                                <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                                  {subCaption}
                                </div>
                                {sess.detailNote && (
                                  <div
                                    data-testid="session-detail-note"
                                    className="mt-2 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-cyan-400/20 text-[11px] font-bold text-cyan-200 leading-snug break-words"
                                  >
                                    {sess.detailNote}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* شريط دلالي سفلي رفيع */}
                            <div className={`h-1 w-full ${accentStrip}`} />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-slate-950/55 border border-white/10 rounded-2xl p-6 text-center text-xs sm:text-sm font-bold text-slate-300">
                      لا توجد حصص مطابقة للتصفية المختارة في هذا الشهر.
                    </div>
                  )}
                </div>

                {/* تذييل بيان الحضور للطباعة */}
                <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-bold text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <CalendarCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>سجل حضور مستخرج من منصة مستر محمد الجزار للرياضيات</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span dir="ltr" className="text-cyan-300 font-black font-mono-num">
                      {TEACHER_PHONE_LOCAL}
                    </span>
                    <span className="text-slate-600">|</span>
                    <span className="text-white font-black">إشراف: مستر محمد الجزار</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* أزرار طباعة سجل الحضور كـ PDF أو تنزيله كصورة */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 no-print">
            <button
              type="button"
              onClick={handleDownloadAttendanceImage}
              disabled={isExportingImage || isExportingPdf || !currentMonthRecord}
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-cyan-400/35 hover:border-cyan-400 text-cyan-200 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-5 h-5 text-cyan-300 shrink-0" />
              <span>{isExportingImage ? 'جاري التحميل...' : 'تنزيل سجل الحضور كصورة'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadAttendancePdf}
              disabled={isExportingPdf || isExportingImage || !currentMonthRecord}
              data-testid="print-attendance-pdf-btn"
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-l from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-5 h-5 stroke-[2.5] shrink-0" />
              <span>{isExportingPdf ? 'جاري تجهيز ملف PDF...' : 'تحميل سجل الحضور (PDF)'}</span>
            </button>

            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-900/85 hover:bg-slate-900 border border-emerald-400/35 hover:border-emerald-400 text-emerald-200 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all"
            >
              <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>تواصل مع مستر محمد الجزار</span>
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
