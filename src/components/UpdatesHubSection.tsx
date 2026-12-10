import React, { useMemo, useState } from 'react';
import { BellRing, Calendar, ExternalLink, GraduationCap, Radio, Sparkles } from 'lucide-react';
import { UrgentAnnouncementItem } from '../services/sheetsService';

interface UpdatesHubSectionProps {
  announcements: UrgentAnnouncementItem[];
  onOpenSchedule: () => void;
  onOpenLookup: () => void;
}

export const UpdatesHubSection: React.FC<UpdatesHubSectionProps> = ({
  announcements,
  onOpenSchedule,
  onOpenLookup,
}) => {
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('all');

  const gradeFilters = useMemo(() => {
    const unique = new Set<string>();
    for (const item of announcements) {
      if (item.targetGrade && item.targetGrade.trim()) {
        unique.add(item.targetGrade.trim());
      }
    }
    return Array.from(unique);
  }, [announcements]);

  const visibleAnnouncements = useMemo(() => {
    if (selectedGradeFilter === 'all') return announcements;
    return announcements.filter(
      (item) => (item.targetGrade || '').trim() === selectedGradeFilter
    );
  }, [announcements, selectedGradeFilter]);

  return (
    <section
      data-testid="updates-hub-section"
      className="bg-slate-900/70 backdrop-blur-xl border border-amber-400/30 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5 text-right no-print"
    >
      {/* الهيدر */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-black">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <BellRing className="w-3.5 h-3.5 text-amber-400" />
            <span>محدّث لحظياً من المنصة</span>
          </div>
          <h2 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
            <span>مركز التحديثات والإعلانات الهامة</span>
          </h2>
        </div>

        <a
          href="https://www.whatsapp.com/channel/0029Vb8MUHDGufIrGScOL22o"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-black transition-all"
        >
          <Radio className="w-3.5 h-3.5 text-emerald-400" />
          <span>انضم لقناة الواتساب للتنبيهات</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* أزرار فلترة حسب الصف (تظهر لو في أكثر من صف) */}
      {gradeFilters.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedGradeFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
              selectedGradeFilter === 'all'
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                : 'bg-slate-950/70 text-slate-300 border-white/10 hover:border-amber-400/40'
            }`}
          >
            جميع التحديثات ({announcements.length})
          </button>
          {gradeFilters.map((grade) => (
            <button
              key={grade}
              type="button"
              onClick={() => setSelectedGradeFilter(grade)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer ${
                selectedGradeFilter === grade
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-sm'
                  : 'bg-slate-950/70 text-slate-300 border-white/10 hover:border-cyan-400/40'
              }`}
            >
              {grade}
            </button>
          ))}
        </div>
      )}

      {/* قائمة التحديثات */}
      {visibleAnnouncements.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleAnnouncements.map((item, idx) => (
            <article
              key={`${item.text.slice(0, 24)}-${idx}`}
              className="p-4 rounded-2xl bg-slate-950/75 border border-white/10 hover:border-amber-400/40 transition-colors space-y-2.5 flex flex-col justify-between"
            >
              <div className="flex items-center flex-wrap gap-2">
                {item.targetGrade ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-black">
                    <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                    <span>{item.targetGrade}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[11px] font-black">
                    <span>إعلان عام</span>
                  </span>
                )}

                {item.date && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 text-[11px] font-bold font-mono-num">
                    <Calendar className="w-3 h-3 text-cyan-400" />
                    <span dir="ltr">{item.date}</span>
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm font-bold text-slate-100 leading-relaxed break-words">
                {item.text}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-950/70 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-black text-white">
              لا توجد تنبيهات عاجلة حالياً — جميع المواعيد والتقييمات تسير بانتظام
            </p>
            <p className="text-xs font-bold text-slate-300">
              يتم تحديث هذا القسم تلقائياً فور نشر أي موعد امتحان أو مراجعة أو تغيير في المواعيد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenLookup}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-black cursor-pointer transition-colors"
            >
              استعلم عن درجاتك
            </button>
            <button
              type="button"
              onClick={onOpenSchedule}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-black cursor-pointer transition-colors"
            >
              عرض جدول المواعيد
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
