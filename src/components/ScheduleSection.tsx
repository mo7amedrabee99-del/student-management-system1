import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Calendar, Clock, GraduationCap, Search, X } from 'lucide-react';
import { StageId } from '../utils/grading';
import { GradeScheduleGroup, StageSchedulesMap } from '../services/sheetsService';

export interface StageCardItem {
  id: StageId;
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
  accentGradient: string;
  iconBg: string;
  icon: 'primary' | 'prep' | 'secondary';
}

interface ScheduleSectionProps {
  stageCards: StageCardItem[];
  stageSchedules: StageSchedulesMap;
  selectedScheduleStage: StageId | null;
  onSelectStage: (stage: StageId | null) => void;
  onBackHome: () => void;
  formatStageScheduleSummary: (groups: GradeScheduleGroup[]) => string;
}

export const ScheduleSection: React.FC<ScheduleSectionProps> = ({
  stageCards,
  stageSchedules,
  selectedScheduleStage,
  onSelectStage,
  onBackHome,
  formatStageScheduleSummary,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredGradeBlocks = useMemo(() => {
    if (!selectedScheduleStage) return [];
    const blocks = stageSchedules[selectedScheduleStage] || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return blocks;

    return blocks
      .map((block) => {
        const gradeMatch = block.gradeTitle.toLowerCase().includes(q);
        if (gradeMatch) return block;
        const matchingSessions = block.sessions.filter((session) => {
          const haystack = [
            session.groupLabel,
            session.days,
            session.time,
            session.statusNote,
            ...(session.extraFields || []).map((f) => `${f.title} ${f.value}`),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...block, sessions: matchingSessions };
      })
      .filter((block) => block.sessions.length > 0);
  }, [selectedScheduleStage, stageSchedules, searchQuery]);

  return (
    <motion.div
      key="page-schedule"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.2 }}
      data-testid="schedule-page"
      className="space-y-6 text-right"
    >
      <AnimatePresence>
        {!selectedScheduleStage ? (
          /* 1. صفحة اختيار المرحلة لعرض جدول مواعيدها */
          <motion.section
            key="schedule-select-stage"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.25 }}
            className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-black">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                  <span>مواعيد المجموعات الدراسية</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  اختر المرحلة الدراسية لعرض جدول المواعيد
                </h2>
              </div>

              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-black text-cyan-200 border border-white/15 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للرئيسية</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {stageCards.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  data-testid={`schedule-stage-card-${stage.id}`}
                  onClick={() => {
                    setSearchQuery('');
                    onSelectStage(stage.id);
                  }}
                  className="group relative p-6 rounded-3xl text-right transition-all cursor-pointer overflow-hidden border-2 bg-slate-950/65 hover:bg-gradient-to-br hover:from-cyan-500/25 hover:via-teal-600/20 hover:to-slate-900/90 border-white/15 hover:border-cyan-400 hover:shadow-[0_15px_35px_rgba(6,182,212,0.28)] hover:scale-[1.02] flex flex-col justify-between gap-5"
                >
                  <div className="flex items-center justify-between w-full">
                    <div
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-transform group-hover:scale-105 ${stage.iconBg}`}
                    >
                      <Calendar className="w-6 h-6" />
                    </div>

                    <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 group-hover:bg-cyan-400 group-hover:text-slate-950 transition-colors">
                      عرض الجدول ←
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xl font-black text-white">
                      جدول {stage.shortTitle}
                    </div>
                    <div className="text-xs font-bold text-emerald-300">
                      {formatStageScheduleSummary(stageSchedules[stage.id] || [])}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </motion.section>
        ) : (
          /* 2. صفحة جدول المواعيد المنسق للمرحلة المختارة */
          <motion.section
            key={`schedule-detail-${selectedScheduleStage}`}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.25 }}
            data-testid={`schedule-detail-${selectedScheduleStage}`}
            className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6"
          >
            {/* شريط علوي مع زر الرجوع لاختيار مرحلة أخرى */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-black">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>مواعيد الحصص المعتمدة</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  جدول مواعيد{' '}
                  {stageCards.find((s) => s.id === selectedScheduleStage)?.fullTitle}
                </h2>
              </div>

              <button
                type="button"
                data-testid="back-to-schedule-stages-btn"
                onClick={() => {
                  setSearchQuery('');
                  onSelectStage(null);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-black text-white border border-white/15 cursor-pointer transition-all"
              >
                <ArrowRight className="w-4 h-4 text-cyan-300" />
                <span>تغيير المرحلة</span>
              </button>
            </div>

            {/* شريط بحث سريع داخل جدول المرحلة */}
            <div className="relative">
              <Search className="w-4 h-4 text-cyan-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالصف أو اليوم أو الموعد (مثال: السبت، الأول، 4:00)..."
                className="w-full pr-11 pl-10 py-3 rounded-2xl bg-slate-950/75 border border-white/15 focus:border-cyan-400 focus:outline-none text-xs sm:text-sm font-bold text-white placeholder:text-slate-400 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* بطاقات وجداول الصفوف داخل المرحلة المختارة */}
            {filteredGradeBlocks.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-950/60 border border-white/10 text-center space-y-2">
                <p className="text-sm font-black text-slate-200">
                  لا توجد مواعيد مطابقة لبحثك "{searchQuery}"
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-black text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                >
                  عرض جميع مواعيد المرحلة
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {filteredGradeBlocks.map((gradeBlock) => (
                  <div
                    key={gradeBlock.gradeTitle}
                    className="bg-slate-950/70 border border-cyan-400/25 rounded-2xl overflow-hidden shadow-lg"
                  >
                    {/* رأس الصف الدراسي */}
                    <div className="bg-gradient-to-l from-cyan-500/20 via-teal-500/15 to-slate-900 px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-cyan-400 text-slate-950 flex items-center justify-center font-black">
                          <GraduationCap className="w-5 h-5" />
                        </div>
                        <h3 className="text-base sm:text-lg font-black text-white">
                          {gradeBlock.gradeTitle}
                        </h3>
                      </div>
                      <span className="px-3 py-1 rounded-lg bg-white/10 text-cyan-200 text-xs font-black">
                        {gradeBlock.sessions.length === 1
                          ? 'مجموعة واحدة'
                          : `${gradeBlock.sessions.length} مجموعات`}
                      </span>
                    </div>

                    {/* صفوف المواعيد داخل الصف الدراسي */}
                    <div className="divide-y divide-white/10">
                      {gradeBlock.sessions.map((session, idx) => (
                        <div
                          key={`${gradeBlock.gradeTitle}-${idx}`}
                          className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/5 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center text-xs font-black shrink-0">
                              {idx + 1}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                {session.groupLabel && (
                                  <span className="text-xs font-bold text-slate-300">
                                    {session.groupLabel}
                                  </span>
                                )}
                                {session.statusNote && (
                                  <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[11px] font-black">
                                    {session.statusNote}
                                  </span>
                                )}
                                {session.extraFields &&
                                  session.extraFields.map((field, fIdx) => (
                                    <span
                                      key={fIdx}
                                      className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[11px] font-black"
                                    >
                                      {field.title ? `${field.title}: ${field.value}` : field.value}
                                    </span>
                                  ))}
                              </div>
                              <div className="text-sm sm:text-base font-black text-white flex items-center gap-2 mt-1">
                                <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
                                <span>{session.days}</span>
                              </div>
                            </div>
                          </div>

                          {session.time && (
                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-emerald-500/20 to-cyan-500/20 border border-emerald-400/35 text-emerald-200 text-xs sm:text-sm font-black self-start sm:self-center">
                              <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                              <span>{session.time}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
