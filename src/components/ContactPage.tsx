import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ExternalLink,
  MapPin,
  MessageCircle,
  MonitorPlay,
  Radio,
  Send,
  Share2,
} from 'lucide-react';

interface ContactPageProps {
  onBackHome: () => void;
}

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.52A3.01 3.01 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3.01 3.01 0 0 0 2.12 2.13c1.88.52 9.38.52 9.38.52s7.5 0 9.38-.52a3.01 3.01 0 0 0 2.12-2.13A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.77l-.44 2.89h-2.33v6.99A10 10 0 0 0 22 12Z" />
  </svg>
);

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const TikTokIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.6-2.59 2.59 2.59 0 0 1 2.6-2.59c.27 0 .53.04.77.12V9.68a5.68 5.68 0 0 0-.77-.05A5.68 5.68 0 0 0 4.18 15.3 5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.01a7.3 7.3 0 0 0 4.28 1.38V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
  </svg>
);

export const ContactPage: React.FC<ContactPageProps> = ({ onBackHome }) => {
  return (
    <motion.section
      key="page-contact"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.25 }}
      data-testid="contact-page"
      className="bg-slate-900/70 backdrop-blur-xl border border-cyan-400/30 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-8 text-right"
    >
      {/* رأس صفحة روابط التواصل */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-black">
            <Share2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>القنوات والمنصات الرسمية</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            روابط التواصل والمحتوى — مستر محمد الجزار
          </h2>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-black text-cyan-200 border border-white/15 cursor-pointer transition-all"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </div>

      {/* القسم الأول: تواصل */}
      <div className="space-y-3.5">
        <h3 className="text-base sm:text-lg font-black text-cyan-300 flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-emerald-400" />
          <span>تواصل</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* واتساب */}
          <a
            href="https://api.whatsapp.com/send/?phone=201009617278"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-emerald-500/20 hover:to-slate-950 border border-emerald-400/35 hover:border-emerald-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center group-hover:bg-emerald-500 group-hover:text-slate-950 transition-colors">
                <MessageCircle className="w-6 h-6 stroke-[2.2]" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">واتساب</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                تواصل معي مباشرة
              </p>
            </div>
          </a>

          {/* قناة الواتساب */}
          <a
            href="https://www.whatsapp.com/channel/0029Vb8MUHDGufIrGScOL22o"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-teal-500/20 hover:to-slate-950 border border-teal-400/35 hover:border-teal-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-400/40 text-teal-300 flex items-center justify-center group-hover:bg-teal-400 group-hover:text-slate-950 transition-colors">
                <Radio className="w-6 h-6 stroke-[2.2]" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-teal-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">قناة الواتساب</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                انضم لمتابعة أحدث المراجعات، ملخصات الشرح، والأخبار الهامة أولاً بأول
              </p>
            </div>
          </a>

          {/* تيليجرام */}
          <a
            href="https://t.me/MohamedElGazzar"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-sky-500/20 hover:to-slate-950 border border-sky-400/35 hover:border-sky-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-300 flex items-center justify-center group-hover:bg-sky-400 group-hover:text-slate-950 transition-colors">
                <Send className="w-6 h-6 stroke-[2.2]" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-sky-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">تيليجرام</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                انضم لقناتنا على التيليجرام
              </p>
            </div>
          </a>
        </div>
      </div>

      {/* القسم الثاني: المحتوى */}
      <div className="space-y-3.5 pt-2 border-t border-white/10">
        <h3 className="text-base sm:text-lg font-black text-cyan-300 flex items-center gap-2">
          <MonitorPlay className="w-5 h-5 text-cyan-400" />
          <span>المحتوى</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* المنصة */}
          <a
            href="https://www.youtube.com/@MrMohamedElgazzar"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-cyan-500/20 hover:to-slate-950 border border-cyan-400/35 hover:border-cyan-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center group-hover:bg-cyan-400 group-hover:text-slate-950 transition-colors">
                <MonitorPlay className="w-6 h-6 stroke-[2.2]" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-cyan-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">المنصة</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                منصتنا التعليمية
              </p>
            </div>
          </a>

          {/* يوتيوب */}
          <a
            href="https://www.youtube.com/@MrMohamedElgazzar"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-rose-500/20 hover:to-slate-950 border border-rose-400/35 hover:border-rose-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-300 flex items-center justify-center group-hover:bg-rose-500 group-hover:text-white transition-colors">
                <YouTubeIcon className="w-6 h-6" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-rose-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">يوتيوب</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                اشترك في قناة اليوتيوب
              </p>
            </div>
          </a>

          {/* فيسبوك */}
          <a
            href="https://www.facebook.com/MrElgazzar"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-blue-500/20 hover:to-slate-950 border border-blue-400/35 hover:border-blue-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/40 text-blue-300 flex items-center justify-center group-hover:bg-blue-500 group-hover:text-white transition-colors">
                <FacebookIcon className="w-6 h-6" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">فيسبوك</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                تابع صفحتنا
              </p>
            </div>
          </a>

          {/* إنستجرام */}
          <a
            href="https://www.instagram.com/elgazzar_2"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-pink-500/20 hover:to-slate-950 border border-pink-400/35 hover:border-pink-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-pink-500/20 border border-pink-400/40 text-pink-300 flex items-center justify-center group-hover:bg-pink-500 group-hover:text-white transition-colors">
                <InstagramIcon className="w-6 h-6" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-pink-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">إنستجرام</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                تابعنا على إنستجرام
              </p>
            </div>
          </a>

          {/* تيك توك */}
          <a
            href="https://www.tiktok.com/@elgazzar_2"
            target="_blank"
            rel="noopener noreferrer"
            className="group p-5 rounded-2xl bg-slate-950/70 hover:bg-gradient-to-br hover:from-violet-500/20 hover:to-slate-950 border border-violet-400/35 hover:border-violet-400 flex flex-col justify-between gap-4 transition-all hover:scale-[1.02] shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-400/40 text-violet-300 flex items-center justify-center group-hover:bg-violet-500 group-hover:text-white transition-colors">
                <TikTokIcon className="w-6 h-6" />
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-violet-300 transition-colors" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">تيك توك</div>
              <p className="text-xs font-bold text-slate-300 leading-relaxed">
                دروس قصيرة
              </p>
            </div>
          </a>
        </div>
      </div>

      {/* القسم الثالث: المكان */}
      <div className="space-y-3.5 pt-2 border-t border-white/10">
        <h3 className="text-base sm:text-lg font-black text-cyan-300 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-emerald-400" />
          <span>المكان</span>
        </h3>

        <a
          href="https://www.google.com/maps?q=Mohamed+ElGazzar+Academy"
          target="_blank"
          rel="noopener noreferrer"
          className="group p-5 rounded-2xl bg-gradient-to-l from-emerald-500/15 via-cyan-500/10 to-slate-950/80 border border-emerald-400/40 hover:border-emerald-300 flex items-center justify-between gap-4 transition-all hover:scale-[1.01] shadow-lg"
        >
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center group-hover:bg-emerald-400 group-hover:text-slate-950 transition-colors shrink-0">
              <MapPin className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="space-y-1">
              <div className="text-base sm:text-lg font-black text-white">خريطة جوجل</div>
              <p className="text-xs sm:text-sm font-bold text-slate-300">
                اتبع خريطة جوجل للوصول إلينا
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-xs font-black shrink-0 group-hover:bg-emerald-400 group-hover:text-slate-950 transition-colors">
            <span>فتح الموقع</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </a>
      </div>
    </motion.section>
  );
};
