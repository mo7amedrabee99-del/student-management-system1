import React from 'react';
import { Calendar, Camera, GraduationCap, Home, MessageCircle, Share2, Sparkles } from 'lucide-react';
import { TEACHER_PHONE_LOCAL, buildGeneralWhatsAppUrl } from '../utils/grading';

type FooterPageTab = 'home' | 'board' | 'schedule' | 'contact';

interface SiteFooterProps {
  onNavigate: (page: FooterPageTab) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="no-print relative z-10 mt-10 border-t border-cyan-400/20 bg-slate-950/85 backdrop-blur-xl pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6 text-right">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {/* هوية المنصة */}
          <div className="space-y-2.5 sm:col-span-1">
            <div className="inline-flex items-center gap-2 text-cyan-300 font-black text-sm">
              <GraduationCap className="w-5 h-5 text-cyan-400" />
              <span>منصة مستر محمد الجزار</span>
            </div>
            <p className="text-xs font-bold text-slate-400 leading-relaxed">
              منصة تعليمية متكاملة لمتابعة درجات واختبارات وحضور طلاب الرياضيات للمراحل الابتدائية والإعدادية والثانوية لحظياً.
            </p>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-emerald-300 text-[11px] font-black">
              <Sparkles className="w-3 h-3 text-emerald-400" />
              <span>تحديث تلقائي ومستمر للبيانات</span>
            </div>
          </div>

          {/* روابط سريعة */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black text-white">أقسام المنصة</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer text-right"
              >
                <Home className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>الرئيسية</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('board')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-amber-300 transition-colors cursor-pointer text-right"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>سبورة الحصص</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer text-right"
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>جدول المواعيد</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-emerald-300 transition-colors cursor-pointer text-right"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>روابط التواصل</span>
              </button>
            </div>
          </div>

          {/* تواصل مباشر */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black text-white">للاستفسار والحجز</h3>
            <a
              href={buildGeneralWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-black transition-all w-full sm:w-auto justify-center sm:justify-start"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>واتساب مباشر:</span>
              <span dir="ltr" className="font-mono-num text-white">
                {TEACHER_PHONE_LOCAL}
              </span>
            </a>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-bold text-slate-400">
          <span>© {currentYear} منصة مستر محمد الجزار — جميع الحقوق محفوظة</span>
          <span className="text-cyan-300/80">الرياضيات بأسلوب عصري ومنظم</span>
        </div>
      </div>
    </footer>
  );
};
