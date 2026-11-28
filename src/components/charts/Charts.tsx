import React, { useState } from 'react';
import { formatCurrency } from '../../lib/api.ts';

export interface MonthlyPoint {
  month?: string;
  period?: string;
  invoiced: number;
  collected: number;
}

export function MonthlyRevenueChart({
  data,
  currency = 'USD',
}: {
  data: MonthlyPoint[];
  currency?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No billing periods match the selected filters.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [Number(d.invoiced || 0), Number(d.collected || 0)])
  );

  const chartHeight = 190;
  const topPad = 18;
  const bottomPad = 28;
  const usableHeight = chartHeight - topPad - bottomPad;
  const colWidth = 84;
  const chartWidth = Math.max(420, data.length * colWidth + 40);

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-5 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
            Invoiced
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
            Collected
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {data[hoveredIdx].month || data[hoveredIdx].period}:{' '}
            {formatCurrency(data[hoveredIdx].invoiced, currency)} billed ·{' '}
            {formatCurrency(data[hoveredIdx].collected, currency)} collected
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-52 min-w-[380px]"
          role="img"
          aria-label="Monthly invoiced vs collected revenue chart"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = topPad + usableHeight * (1 - tick);
            return (
              <line
                key={tick}
                x1={16}
                x2={chartWidth - 16}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
            );
          })}

          {data.map((point, idx) => {
            const label = point.month || point.period || '';
            const invH = (Number(point.invoiced || 0) / maxVal) * usableHeight;
            const colH = (Number(point.collected || 0) / maxVal) * usableHeight;
            const xCenter = 48 + idx * colWidth;
            const barW = 20;

            return (
              <g
                key={label + idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={xCenter - barW - 2}
                  y={topPad + usableHeight - invH}
                  width={barW}
                  height={Math.max(2, invH)}
                  rx={3}
                  className={`transition-opacity ${
                    hoveredIdx === idx ? 'fill-blue-500' : 'fill-blue-600'
                  }`}
                />
                <rect
                  x={xCenter + 2}
                  y={topPad + usableHeight - colH}
                  width={barW}
                  height={Math.max(2, colH)}
                  rx={3}
                  className={`transition-opacity ${
                    hoveredIdx === idx ? 'fill-emerald-500' : 'fill-emerald-600'
                  }`}
                />
                <text
                  x={xCenter}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function InvoiceStatusBreakdown({
  items,
  currency = 'USD',
}: {
  items: Array<{ status: string; count: number; amount: number }>;
  currency?: string;
}) {
  const totalAmount = items.reduce((s, i) => s + Number(i.amount || 0), 0);
  const colorMap: Record<string, string> = {
    paid: 'bg-emerald-600',
    sent: 'bg-blue-600',
    partial: 'bg-amber-500',
    overdue: 'bg-red-600',
    draft: 'bg-slate-400',
    void: 'bg-slate-300 dark:bg-slate-700',
  };

  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
        No invoices recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="h-3 w-full rounded-md overflow-hidden flex bg-slate-100 dark:bg-slate-800">
        {items.map((item) => {
          const pct = totalAmount > 0 ? (Number(item.amount || 0) / totalAmount) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={item.status}
              style={{ width: `${pct}%` }}
              className={`${colorMap[item.status] || 'bg-slate-500'} h-full`}
              title={`${item.status}: ${formatCurrency(item.amount, currency)}`}
            />
          );
        })}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((item) => (
          <div key={item.status} className="py-2 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-xs ${colorMap[item.status] || 'bg-slate-500'}`}
              />
              <span className="capitalize font-medium text-slate-800 dark:text-slate-200">
                {item.status}
              </span>
              <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                {item.count} {item.count === 1 ? 'invoice' : 'invoices'}
              </span>
            </div>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
              {formatCurrency(item.amount, currency)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
