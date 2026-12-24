import React, { useState } from 'react';
import { formatPKR } from '../utils/finance';

export const SalesCollectionTrendChart: React.FC<{
  series: { label: string; sales: number; collections: number; expenses: number }[];
}> = ({ series }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(
    1,
    ...series.flatMap((d) => [d.sales, d.collections, d.expenses])
  );

  const width = 620;
  const height = 220;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const groupW = chartW / Math.max(1, series.length);

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#4F46E5]" />
            Sales
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#10B981]" />
            Collections
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#EA580C]" />
            Expenses
          </span>
        </div>
        {hoveredIdx !== null && series[hoveredIdx] && (
          <div className="text-xs font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
            {series[hoveredIdx].label}: Sales {formatPKR(series[hoveredIdx].sales, true)} · Coll.{' '}
            {formatPKR(series[hoveredIdx].collections, true)}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
        role="img"
        aria-label="Monthly sales, collections, and expenses chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = padT + chartH * (1 - tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-[#E2E8F0] dark:stroke-[#334155]"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#475569] dark:fill-[#94A3B8] text-[10px] font-mono font-bold"
              >
                {tick === 0 ? '0' : `${Math.round((maxVal * tick) / 100000)}L`}
              </text>
            </g>
          );
        })}

        {series.map((d, idx) => {
          const x0 = padL + idx * groupW + groupW * 0.16;
          const barW = Math.max(6, (groupW * 0.68) / 3 - 2);
          const bars = [
            { val: d.sales, cls: 'fill-[#4F46E5]' },
            { val: d.collections, cls: 'fill-[#10B981]' },
            { val: d.expenses, cls: 'fill-[#EA580C]' },
          ];
          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {bars.map((b, bIdx) => {
                const bh = Math.max(2, (b.val / maxVal) * chartH);
                return (
                  <rect
                    key={bIdx}
                    x={x0 + bIdx * (barW + 3)}
                    y={padT + chartH - bh}
                    width={barW}
                    height={bh}
                    rx={4}
                    className={`${b.cls} transition-opacity ${
                      hoveredIdx !== null && hoveredIdx !== idx ? 'opacity-45' : 'opacity-100'
                    }`}
                  />
                );
              })}
              <text
                x={padL + idx * groupW + groupW / 2}
                y={height - 6}
                textAnchor="middle"
                className="fill-[#475569] dark:fill-[#94A3B8] text-[11px] font-bold"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const LeadFunnelChart: React.FC<{
  stages: { stage: string; count: number }[];
}> = ({ stages }) => {
  const max = Math.max(1, ...stages.map((s) => s.count));
  return (
    <div className="space-y-2.5">
      {stages.map((item) => {
        const pct = Math.round((item.count / max) * 100);
        return (
          <div key={item.stage} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <strong className="font-bold text-[#0F172A] dark:text-white">{item.stage}</strong>
              <span className="font-mono font-bold tabular-nums text-[#4F46E5] dark:text-[#A5B4FC]">
                {item.count}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E2E8F0] dark:bg-[#1E293B] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] transition-all duration-300"
                style={{ width: `${Math.max(6, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
