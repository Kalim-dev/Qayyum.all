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
        <div className="flex items-center gap-4 text-xs text-[#67748E] dark:text-[#A8B8D8]">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#5E72E4]" />
            Sales
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#2DCE89]" />
            Collections
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#FB6340]" />
            Expenses
          </span>
        </div>
        {hoveredIdx !== null && series[hoveredIdx] && (
          <div className="text-xs font-mono font-bold tabular-nums text-[#344767] dark:text-white">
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
                className="stroke-[#E9ECEF] dark:stroke-[#323A54]"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#67748E] dark:fill-[#A8B8D8] text-[10px] font-mono font-bold"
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
            { val: d.sales, cls: 'fill-[#5E72E4]' },
            { val: d.collections, cls: 'fill-[#2DCE89]' },
            { val: d.expenses, cls: 'fill-[#FB6340]' },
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
                className="fill-[#67748E] dark:fill-[#A8B8D8] text-[11px] font-bold"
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
              <strong className="font-bold text-[#344767] dark:text-white">{item.stage}</strong>
              <span className="font-mono font-bold tabular-nums text-[#5E72E4] dark:text-[#8294F2]">
                {item.count}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E9ECEF] dark:bg-[#1B254B] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#5E72E4] to-[#11CDEF] transition-all duration-300"
                style={{ width: `${Math.max(6, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
