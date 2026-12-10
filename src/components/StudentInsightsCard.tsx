import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Flame,
  Lightbulb,
  Share2,
  Sparkles,
  Target,
  AlertTriangle,
} from 'lucide-react';
import { StudentRecord } from '../data/mockDatabase';
import { StudentPerformanceSummary } from '../utils/grading';

interface StudentInsightsCardProps {
  student: StudentRecord;
  summary: StudentPerformanceSummary;
}

export const StudentInsightsCard: React.FC<StudentInsightsCardProps> = ({
  student,
  summary,
}) => {
  const analysis = useMemo(() => {
    const scored = summary.parsedCards.filter(
      (c) =>
        !c.isPending &&
        !c.isTextValue &&
        !c.isAttendanceOrPercentageOnly &&
        typeof c.percentage === 'number' &&
        Number.isFinite(c.percentage)
    );

    const strengths = [...scored]
      .filter((c) => c.percentage >= 85)
      .sort((a, b) => b.percentage - a.percentage)
      .slice(0, 3);

    const focusAreas = [...scored]
      .filter((c) => c.percentage < 75)
      .sort((a, b) => a.percentage - b.percentage)
      .slice(0, 3);

    const pendingCount = summary.parsedCards.filter((c) => c.isPending).length;

    const pct = summary.overallPercentage;
    let nextGoalTitle = 'الحفاظ على الصدارة والامتياز';
    let nextGoalTip =
      'مستواك ممتاز جداً! استمر في حل النماذج الشاملة ومراجعة أفكار المسائل المميزة أسبوعياً.';

    if (pct < 95 && pct >= 85) {
      nextGoalTitle = `هدفك القادم: الوصول إلى 95%+ (${95 - pct}% فقط متبقية)`;
      nextGoalTip =
        'أنت قريب جداً من لقب الأسطورة! ركّز على مراجعة الأخطاء البسيطة في الاختبارات السابقة.';
    } else if (pct < 85 && pct >= 70) {
      nextGoalTitle = `هدفك القادم: الوصول إلى الامتياز 85%+ (${85 - pct}% متبقية)`;
      nextGoalTip =
        'مستواك جيد وفي تطور — خصص 20 دقيقة يومياً لحل تدريبات على الدروس الأقل درجة.';
    } else if (pct < 70) {
      nextGoalTitle = 'خطة رفع المستوى السريعة';
      nextGoalTip =
        'ابدأ بمراجعة صور سبورة الحصص بانتظام، وتواصل مع مستر محمد الجزار لتحديد أهم الدروس للمراجعة.';
    }

    return { scoredCount: scored.length, strengths, focusAreas, pendingCount, nextGoalTitle, nextGoalTip };
  }, [summary]);

  const parentShareUrl = useMemo(() => {
    const msg = [
      `📊 تقرير مستوى الطالب — منصة مستر محمد الجزار`,
      `👤 الطالب: ${student.name}`,
      `🎓 الصف: ${student.grade}`,
      `⭐ النسبة الكلية: ${summary.overallPercentage}% (${summary.badge.gradeLabel})`,
      `🏆 التقييم: ${summary.badge.title}`,
      summary.totalMax > 0 ? `📝 المجموع: ${summary.totalEarned} / ${summary.totalMax}` : '',
      `🔗 رابط المنصة: https://elgazzar-grades-schedules.vercel.app/`,
    ]
      .filter(Boolean)
      .join('\n');
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
  }, [student.name, student.grade, summary]);

  return (
    <div
      data-testid="student-insights-card"
      className="no-print bg-gradient-to-br from-slate-900/90 via-slate-950/90 to-cyan-950/40 border border-cyan-400/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl"
    >
      {/* الهيدر وزر المشاركة السريعة لولي الأمر */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 to-emerald-400/25 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
              <span>التحليل الذكي وخطة التطوير</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            </h3>
            <p className="text-[11px] font-bold text-slate-400">
              ملخص تلقائي لنقاط القوة والتركيز بناءً على درجاتك الحالية
            </p>
          </div>
        </div>

        <a
          href={parentShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-black transition-all"
        >
          <Share2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>مشاركة النتيجة على واتساب</span>
        </a>
      </div>

      {/* بطاقات التحليل الثلاث */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* 1. نقاط القوة */}
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>أبرز نقاط القوة</span>
          </div>
          {analysis.strengths.length > 0 ? (
            <ul className="space-y-1.5">
              {analysis.strengths.map((item, idx) => (
                <li
                  key={`${item.title}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs font-bold text-slate-200"
                >
                  <span className="truncate">{item.cleanTitle || item.title}</span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-black font-mono-num shrink-0"
                  >
                    {item.percentage}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-bold text-slate-300 leading-relaxed">
              كل اختبار جديد فرصة لإضافة نقطة قوة جديدة في سجلك!
            </p>
          )}
        </div>

        {/* 2. نقاط تحتاج تركيز */}
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/25 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>تحتاج لمراجعة إضافية</span>
          </div>
          {analysis.focusAreas.length > 0 ? (
            <ul className="space-y-1.5">
              {analysis.focusAreas.map((item, idx) => (
                <li
                  key={`${item.title}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs font-bold text-slate-200"
                >
                  <span className="truncate">{item.cleanTitle || item.title}</span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-black font-mono-num shrink-0"
                  >
                    {item.percentage}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-bold text-emerald-200/90 leading-relaxed flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>رائع! لا توجد تقييمات ضعيفة مسجلة حتى الآن.</span>
            </p>
          )}
        </div>

        {/* 3. الهدف القادم */}
        <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-400/25 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-cyan-300">
            <Target className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{analysis.nextGoalTitle}</span>
          </div>
          <p className="text-xs font-bold text-slate-200 leading-relaxed">
            {analysis.nextGoalTip}
          </p>
          {analysis.pendingCount > 0 && (
            <div className="text-[11px] font-black text-cyan-300/90 pt-0.5">
              • يوجد {analysis.pendingCount} تقييم قيد الرصد قريباً
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
