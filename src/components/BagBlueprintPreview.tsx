import React from 'react';
import type { BagLayoutBlueprint } from '../types/erp';

interface BagBlueprintPreviewProps {
  widthIn: number;
  heightIn: number;
  gussetIn: number;
  baseColor: string;
  inkColor: string;
  handleType: BagLayoutBlueprint['handleType'];
  printText: string;
  printPlacement: BagLayoutBlueprint['printPlacement'];
  sidesPrinted?: 'Single Side' | 'Double Side';
  blueprintCode?: string;
  plateNo?: string;
  bagType?: string;
  gsm?: number;
  compact?: boolean;
}

export const BagBlueprintPreview: React.FC<BagBlueprintPreviewProps> = ({
  widthIn,
  heightIn,
  gussetIn,
  baseColor,
  inkColor,
  handleType,
  printText,
  printPlacement,
  sidesPrinted = 'Double Side',
  blueprintCode,
  plateNo,
  bagType,
  gsm,
  compact = false,
}) => {
  const safeW = Math.max(6, Math.min(36, Number(widthIn) || 14));
  const safeH = Math.max(6, Math.min(36, Number(heightIn) || 18));
  const safeG = Math.max(0, Math.min(14, Number(gussetIn) || 0));

  // Normalize bag body box inside SVG viewport (280 x 230)
  const maxBodyW = 132;
  const maxBodyH = 128;
  const scale = Math.min(maxBodyW / (safeW + safeG * 0.45), maxBodyH / safeH);
  const bodyW = Math.round(safeW * scale);
  const bodyH = Math.round(safeH * scale);
  const gussetW = Math.max(8, Math.round(safeG * 0.45 * scale));

  const startX = Math.round((280 - (bodyW + gussetW)) / 2);
  const startY = 48 + Math.round((maxBodyH - bodyH) / 2);
  const displayLabel = (printText || 'BRAND').slice(0, 24);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200">
          {blueprintCode || 'DIE-LINE BLUEPRINT'}
        </span>
        <span className="text-[10px] font-mono text-slate-500">
          {safeW}&quot; × {safeH}&quot;{safeG > 0 ? ` × ${safeG}"G` : ''} · {sidesPrinted}
        </span>
      </div>

      <svg
        viewBox="0 0 280 220"
        className={`w-full ${compact ? 'h-36' : 'h-48'} rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800`}
        role="img"
        aria-label={`Bag layout blueprint ${displayLabel}`}
      >
        <defs>
          <pattern id="bpGrid" width="14" height="14" patternUnits="userSpaceOnUse">
            <path
              d="M 14 0 L 0 0 0 14"
              fill="none"
              stroke="#94a3b8"
              strokeOpacity="0.14"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width="280" height="220" fill="url(#bpGrid)" />

        {/* Handle silhouette */}
        {(handleType === 'Loop' || handleType === 'Twisted Paper') && (
          <path
            d={`M ${startX + bodyW * 0.28} ${startY} C ${startX + bodyW * 0.28} ${startY - 26}, ${
              startX + bodyW * 0.72
            } ${startY - 26}, ${startX + bodyW * 0.72} ${startY}`}
            fill="none"
            stroke={handleType === 'Twisted Paper' ? '#b45309' : baseColor}
            strokeWidth={handleType === 'Twisted Paper' ? 3.5 : 5}
            strokeLinecap="round"
          />
        )}

        {/* Main front panel */}
        <rect
          x={startX}
          y={startY}
          width={bodyW}
          height={bodyH}
          rx={2}
          fill={baseColor}
          stroke="#475569"
          strokeWidth={1.2}
        />

        {/* Side gusset isometric strip */}
        {safeG > 0 && (
          <polygon
            points={`${startX + bodyW},${startY} ${startX + bodyW + gussetW},${startY - 6} ${
              startX + bodyW + gussetW
            },${startY + bodyH - 6} ${startX + bodyW},${startY + bodyH}`}
            fill={baseColor}
            fillOpacity={0.78}
            stroke="#475569"
            strokeWidth={1}
          />
        )}

        {/* D-Cut / Die-Cut Handle Window */}
        {(handleType === 'D-Cut' || handleType === 'Die-Cut') && (
          <rect
            x={startX + bodyW * 0.3}
            y={startY + 10}
            width={bodyW * 0.4}
            height={11}
            rx={5.5}
            fill="#F1F5F9"
            stroke="#475569"
            strokeWidth={1}
          />
        )}

        {/* Bottom gusset fold dashed line */}
        <line
          x1={startX + 4}
          y1={startY + bodyH - 8}
          x2={startX + bodyW - 4}
          y2={startY + bodyH - 8}
          stroke={inkColor}
          strokeOpacity={0.45}
          strokeDasharray="3 3"
          strokeWidth={0.9}
        />

        {/* Printed Brand Artwork */}
        {printPlacement === 'Full Pattern' ? (
          <g fill={inkColor} fontFamily="monospace" fontWeight="700" fontSize="7.5" textAnchor="middle">
            <text x={startX + bodyW / 2} y={startY + bodyH * 0.34}>
              {displayLabel}
            </text>
            <text x={startX + bodyW / 2} y={startY + bodyH * 0.56}>
              {displayLabel}
            </text>
            <text x={startX + bodyW / 2} y={startY + bodyH * 0.78}>
              {displayLabel}
            </text>
          </g>
        ) : (
          <text
            x={startX + bodyW / 2}
            y={printPlacement === 'Top Crest' ? startY + bodyH * 0.38 : startY + bodyH * 0.55}
            fill={inkColor}
            fontFamily="sans-serif"
            fontWeight="700"
            fontSize={displayLabel.length > 14 ? '8' : '10'}
            textAnchor="middle"
          >
            {displayLabel}
          </text>
        )}

        {/* Dimension callouts */}
        <line
          x1={startX}
          y1={startY + bodyH + 14}
          x2={startX + bodyW}
          y2={startY + bodyH + 14}
          stroke="#64748b"
          strokeWidth={1}
        />
        <text
          x={startX + bodyW / 2}
          y={startY + bodyH + 25}
          fill="#64748b"
          fontFamily="monospace"
          fontSize="9"
          textAnchor="middle"
        >
          W: {safeW}&quot;{safeG > 0 ? ` + G:${safeG}"` : ''}
        </text>

        <line
          x1={startX - 14}
          y1={startY}
          x2={startX - 14}
          y2={startY + bodyH}
          stroke="#64748b"
          strokeWidth={1}
        />
        <text
          x={startX - 19}
          y={startY + bodyH / 2}
          fill="#64748b"
          fontFamily="monospace"
          fontSize="9"
          textAnchor="middle"
          transform={`rotate(-90 ${startX - 19} ${startY + bodyH / 2})`}
        >
          H: {safeH}&quot;
        </text>
      </svg>

      {!compact && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {bagType || 'Non-Woven'} · {gsm || 80} GSM · {handleType}
          </span>
          <span className="font-mono">Plate: {plateNo || 'Auto-Generated'}</span>
        </div>
      )}
    </div>
  );
};
