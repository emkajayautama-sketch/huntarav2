import React, { useState } from 'react';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  dotClass: string;
}

interface DonutChartProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  centerValue: string | number;
  centerLabel: string;
  slices: DonutSlice[];
  size?: number;
  strokeWidth?: number;
  onSelectSlice?: (id: string) => void;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  title,
  subtitle,
  icon,
  centerValue,
  centerLabel,
  slices,
  size = 148,
  strokeWidth = 20,
  onSelectSlice,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let cumulativeOffset = 0;
  const activeSlice = hoveredId ? slices.find((s) => s.id === hoveredId) : null;

  return (
    <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {icon}
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500">{total} unit</span>
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.value}`).join(', ')}`}
          >
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke="#f1f5f9"
              strokeWidth={strokeWidth}
            />
            {total > 0 &&
              slices.map((slice) => {
                if (slice.value <= 0) return null;
                const fraction = slice.value / total;
                const dashLength = Math.max(0, fraction * circumference - 2);
                const dashArray = `${dashLength} ${circumference}`;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += fraction * circumference;
                const isHovered = hoveredId === slice.id;

                return (
                  <circle
                    key={slice.id}
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    transform={`rotate(-90 ${center} ${center})`}
                    className={`transition-all duration-150 ${onSelectSlice ? 'cursor-pointer' : ''}`}
                    onMouseEnter={() => setHoveredId(slice.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectSlice?.(slice.id)}
                  />
                );
              })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-bold tabular-nums text-slate-900">
              {activeSlice ? activeSlice.value : centerValue}
            </span>
            <span className="max-w-[76px] truncate text-[11px] font-medium text-slate-500">
              {activeSlice ? activeSlice.label : centerLabel}
            </span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2">
          {slices.map((slice) => {
            const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
            const isHovered = hoveredId === slice.id;
            return (
              <li
                key={slice.id}
                onMouseEnter={() => setHoveredId(slice.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectSlice?.(slice.id)}
                className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs transition-colors ${
                  isHovered ? 'bg-slate-50' : ''
                } ${onSelectSlice ? 'cursor-pointer' : ''}`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${slice.dotClass}`} aria-hidden="true" />
                  <span className="truncate text-slate-700">{slice.label}</span>
                </div>
                <div className="shrink-0 font-mono tabular-nums text-slate-900">
                  <span className="font-semibold">{slice.value}</span>
                  <span className="ml-1.5 text-slate-400">({pct}%)</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export interface BarDatum {
  id: string;
  label: string;
  subLabel?: string;
  total: number;
  p100: number;
  p50: number;
  p0: number;
  avgProgres: number;
}

interface StackedBarChartProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  data: BarDatum[];
  onSelectBar?: (item: BarDatum) => void;
}

export const StackedBarChart: React.FC<StackedBarChartProps> = ({
  title,
  subtitle,
  icon,
  data,
  onSelectBar,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.total));

  return (
    <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {icon}
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-emerald-600" aria-hidden="true" />
            <span>100%</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-amber-500" aria-hidden="true" />
            <span>50%</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-slate-300" aria-hidden="true" />
            <span>0%</span>
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-xs text-slate-400">
          Belum ada data untuk grafik batang.
        </div>
      ) : (
        <div className="mt-5">
          <div className="flex h-44 items-end gap-3 border-b border-slate-200 px-1 pb-2">
            {data.map((d) => {
              const heightPct = Math.max(8, Math.round((d.total / maxVal) * 100));
              const pct100 = d.total > 0 ? (d.p100 / d.total) * 100 : 0;
              const pct50 = d.total > 0 ? (d.p50 / d.total) * 100 : 0;
              const pct0 = Math.max(0, 100 - pct100 - pct50);
              const isHovered = hoveredId === d.id;

              return (
                <button
                  key={d.id}
                  type="button"
                  onMouseEnter={() => setHoveredId(d.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectBar?.(d)}
                  title={`${d.label}: ${d.p100} selesai, ${d.p50} struktur, ${d.p0} awal (rata-rata ${d.avgProgres}%)`}
                  className={`group flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus-visible:outline-none ${
                    onSelectBar ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                      isHovered ? 'text-orange-600' : 'text-slate-600'
                    }`}
                  >
                    {d.total}
                  </span>

                  <div
                    className={`flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-md bg-slate-100 transition-transform duration-150 ${
                      isHovered ? '-translate-y-0.5 ring-2 ring-orange-500/40' : ''
                    }`}
                    style={{ height: `${heightPct}%` }}
                  >
                    {pct100 > 0 && (
                      <div className="w-full bg-emerald-600" style={{ height: `${pct100}%` }} />
                    )}
                    {pct50 > 0 && (
                      <div className="w-full bg-amber-500" style={{ height: `${pct50}%` }} />
                    )}
                    {pct0 > 0 && (
                      <div className="w-full bg-slate-300" style={{ height: `${pct0}%` }} />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-start gap-3 px-1">
            {data.map((d) => (
              <div key={d.id} className="min-w-0 flex-1 text-center">
                <div className="truncate text-[11px] font-medium text-slate-700">{d.label}</div>
                <div className="font-mono text-[10px] tabular-nums text-slate-400">{d.avgProgres}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* Mini Donut SVG untuk baris daftar nama BNBA */
export const MiniProgressDonut: React.FC<{
  percent: number;
  size?: number;
}> = ({ percent, size = 30 }) => {
  const safePct = Math.max(0, Math.min(100, percent));
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safePct / 100);
  const strokeColor =
    safePct === 100 ? '#059669' : safePct >= 50 ? '#f59e0b' : safePct > 0 ? '#0284c7' : '#cbd5e1';

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth={strokeWidth}
      />
      {safePct > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
};
