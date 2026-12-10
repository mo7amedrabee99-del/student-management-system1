import React, { useMemo, useState } from 'react';
import { Award, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { ParsedScoreCard } from '../utils/grading';

interface StudentProgressChartProps {
  parsedCards: ParsedScoreCard[];
}

interface ChartPoint {
  index: number;
  label: string;
  shortLabel: string;
  percentage: number;
  displayValue: string;
  x: number;
  y: number;
}

function truncateLabel(text: string, maxLen = 14): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export const StudentProgressChart: React.FC<StudentProgressChartProps> = ({ parsedCards }) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const numericCards = useMemo(
    () =>
      parsedCards.filter(
        (card) =>
          !card.isPending &&
          !card.isTextValue &&
          !card.isAttendanceOrPercentageOnly &&
          typeof card.percentage === 'number' &&
          Number.isFinite(card.percentage)
      ),
    [parsedCards]
  );

  const chartData = useMemo(() => {
    if (numericCards.length < 2) return null;

    const width = 640;
    const height = 210;
    const padX = 44;
    const padTop = 26;
    const padBottom = 38;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    const points: ChartPoint[] = numericCards.map((card, index) => {
      const pct = Math.min(100, Math.max(0, Math.round(card.percentage ?? 0)));
      const ratioX = numericCards.length === 1 ? 0.5 : index / (numericCards.length - 1);
      // Left-to-right chronological progression for readability
      const x = padX + ratioX * plotW;
      const y = padTop + plotH - (pct / 100) * plotH;
      return {
        index,
        label: card.cleanTitle || card.title,
        shortLabel: truncateLabel(card.cleanTitle || card.title, 13),
        percentage: pct,
        displayValue:
          card.earned !== null && card.max !== null
            ? `${card.earned} / ${card.max}`
            : card.rawValue,
        x,
        y,
      };
    });

    const linePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    const baselineY = padTop + plotH;
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(
      1
    )} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

    const firstPct = points[0].percentage;
    const lastPct = points[points.length - 1].percentage;
    const delta = lastPct - firstPct;
    const bestPoint = points.reduce((best, p) => (p.percentage >= best.percentage ? p : best), points[0]);
    const avgPct = Math.round(points.reduce((sum, p) => sum + p.percentage, 0) / points.length);

    return {
      width,
      height,
      padX,
      padTop,
      plotH,
      baselineY,
      points,
      linePath,
      areaPath,
      delta,
      bestPoint,
      avgPct,
    };
  }, [numericCards]);

  if (!chartData) {
    return null;
  }

  const selectedPoint =
    activeIndex !== null && chartData.points[activeIndex]
      ? chartData.points[activeIndex]
      : chartData.points[chartData.points.length - 1];

  const trendTone =
    chartData.delta > 2
      ? {
          bg: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
          icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />,
          text: `تطور إيجابي (+${chartData.delta}%)`,
        }
      : chartData.delta < -2
        ? {
            bg: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
            icon: <TrendingDown className="w-3.5 h-3.5 text-amber-400" />,
            text: `يحتاج مراجعة (${chartData.delta}%)`,
          }
        : {
            bg: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300',
            icon: <Minus className="w-3.5 h-3.5 text-cyan-400" />,
            text: 'مستوى ثابت ومتوازن',
          };

  return (
    <div
      data-testid="student-progress-chart"
      className="no-print bg-slate-950/75 border border-cyan-400/25 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* العنوان ومؤشر التطور */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <h3 className="text-sm sm:text-base font-black text-cyan-300 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>مؤشر تطور مستوى الطالب عبر التقييمات</span>
          </h3>
          <p className="text-[11px] font-bold text-slate-400">
            اضغط على أي نقطة في الرسم لعرض تفاصيل التقييم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-black ${trendTone.bg}`}
          >
            {trendTone.icon}
            <span>{trendTone.text}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-black text-slate-200">
            <Award className="w-3.5 h-3.5 text-amber-400" />
            <span>أعلى نسبة: {chartData.bestPoint.percentage}%</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] font-black text-cyan-200">
            <span>المتوسط: {chartData.avgPct}%</span>
          </span>
        </div>
      </div>

      {/* تفاصيل النقطة المختارة */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-xs">
        <div className="font-black text-white flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          <span>{selectedPoint.label}</span>
        </div>
        <div className="flex items-center gap-3 font-mono-num">
          <span dir="ltr" className="text-slate-300 font-bold">
            {selectedPoint.displayValue}
          </span>
          <span
            dir="ltr"
            className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-black"
          >
            {selectedPoint.percentage}%
          </span>
        </div>
      </div>

      {/* الرسم البياني التفاعلي */}
      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          className="w-full min-w-[340px] h-auto select-none"
          role="img"
          aria-label="رسم بياني لتطور درجات الطالب"
        >
          <defs>
            <linearGradient id="progressAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="progressLineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>

          {/* خطوط الشبكة الأفقية (0% - 50% - 100%) */}
          {[0, 50, 100].map((tick) => {
            const y = chartData.padTop + chartData.plotH - (tick / 100) * chartData.plotH;
            return (
              <g key={tick}>
                <line
                  x1={chartData.padX}
                  x2={chartData.width - chartData.padX}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.16)"
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={chartData.padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10"
                  fontWeight="700"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* المساحة المظللة تحت المنحنى */}
          <path d={chartData.areaPath} fill="url(#progressAreaGrad)" />

          {/* خط المنحنى */}
          <path
            d={chartData.linePath}
            fill="none"
            stroke="url(#progressLineGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* نقاط التقييمات التفاعلية */}
          {chartData.points.map((pt) => {
            const isSelected = selectedPoint.index === pt.index;
            const dotColor =
              pt.percentage >= 85 ? '#10B981' : pt.percentage >= 65 ? '#22D3EE' : '#F43F5E';

            return (
              <g
                key={`${pt.label}-${pt.index}`}
                className="cursor-pointer"
                onClick={() => setActiveIndex(pt.index)}
                onMouseEnter={() => setActiveIndex(pt.index)}
              >
                {isSelected && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="11"
                    fill={dotColor}
                    fillOpacity="0.22"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? '6.5' : '5'}
                  fill="#070B19"
                  stroke={dotColor}
                  strokeWidth="3"
                />
                <text
                  x={pt.x}
                  y={pt.y - 12}
                  textAnchor="middle"
                  fill={isSelected ? '#FFFFFF' : '#CBD5E1'}
                  fontSize="10.5"
                  fontWeight="800"
                >
                  {pt.percentage}%
                </text>
                <text
                  x={pt.x}
                  y={chartData.height - 10}
                  textAnchor="middle"
                  fill={isSelected ? '#67E8F9' : '#94A3B8'}
                  fontSize="10"
                  fontWeight="700"
                >
                  {pt.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
