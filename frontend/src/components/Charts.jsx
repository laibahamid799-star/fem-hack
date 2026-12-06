import { useState } from 'react';

/**
 * Striped Weekly Bookings Bar Chart matching the Figma "Report Sales" visual grammar
 * (shows real booking volume — zero revenue/payment figures).
 */
export function WeeklyBookingsBarChart({ data = [] }) {
  const maxVal = Math.max(1, ...data.map((d) => d.count));
  const peakIndex = data.reduce(
    (best, item, idx) => (item.count > (data[best]?.count ?? -1) ? idx : best),
    0
  );
  const [selectedIdx, setSelectedIdx] = useState(peakIndex);
  const activeIdx = data[selectedIdx] ? selectedIdx : peakIndex;

  const yTicks = [maxVal, Math.ceil(maxVal * 0.66), Math.ceil(maxVal * 0.33), 0];

  return (
    <div className="flex h-[240px] flex-col justify-between">
      <div className="relative flex flex-1 gap-4 pt-8">
        {/* Y-Axis Labels */}
        <div className="flex flex-col justify-between pb-7 text-right text-xs text-[#7B847E] font-mono tabular-nums w-7 shrink-0">
          {Array.from(new Set(yTicks)).map((tick, idx) => (
            <span key={`${tick}-${idx}`}>{tick}</span>
          ))}
        </div>

        {/* Gridlines + Bars */}
        <div className="relative flex flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="w-full border-b border-dashed border-[#EAEFEA]"
              />
            ))}
          </div>

          <div className="relative z-10 flex flex-1 items-end justify-between gap-2 sm:gap-4 pb-1">
            {data.map((item, idx) => {
              const isActive = idx === activeIdx;
              const pct = item.count === 0 ? 10 : Math.max(18, Math.round((item.count / maxVal) * 100));
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                >
                  {isActive && (
                    <div className="absolute -top-9 z-20 whitespace-nowrap rounded-xl border border-[#D6E1F0] bg-[#F2F4F3] px-3 py-1.5 text-center shadow-sm">
                      <p className="text-xs font-semibold text-[#16191D] font-mono tabular-nums">
                        {item.count} {item.count === 1 ? 'booking' : 'bookings'}
                      </p>
                      <p className="text-[10px] text-[#636C66]">{item.label}</p>
                    </div>
                  )}
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full max-w-[46px] rounded-[10px] transition-all duration-200 ${
                      isActive
                        ? 'bar-hatch-active shadow-sm'
                        : 'bg-[#DCE9FC] group-hover:bg-[#BDD6FA]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 sm:gap-4 text-xs text-[#6B746E]">
            {data.map((item, idx) => (
              <span
                key={item.label}
                className={`flex-1 text-center ${
                  idx === activeIdx ? 'font-semibold text-[#16191D]' : ''
                }`}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const DONUT_COLORS = ['#125FD6', '#F28C38', '#5DA3FA', '#9CBDF2'];

/**
 * Clean SVG Donut Chart matching the Figma "Cost Breakdown" card, showing bookings by Category.
 */
export function CategoryDonutChart({ data = [] }) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const radius = 58;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const segments = data.map((item, index) => {
    const fraction = total > 0 ? item.count / total : 0;
    const dash = Math.max(0, fraction * circumference - (item.count > 0 && data.filter((d) => d.count > 0).length > 1 ? 3 : 0));
    const offset = -cumulative * circumference;
    cumulative += fraction;
    return {
      ...item,
      color: DONUT_COLORS[index % DONUT_COLORS.length],
      dash,
      offset,
    };
  });

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
      <div className="relative flex h-[176px] w-[176px] shrink-0 items-center justify-center">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#EEF2EF"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map(
              (seg) =>
                seg.count > 0 && (
                  <circle
                    key={seg.category}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${seg.dash} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    strokeLinecap="butt"
                  />
                )
            )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-[#16191D] font-mono tabular-nums">
            {total}
          </span>
          <span className="text-[11px] text-[#6B746E]">Total bookings</span>
        </div>
      </div>

      <ul className="flex flex-1 flex-col gap-3 w-full">
        {segments.map((seg) => (
          <li
            key={seg.category}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span className="flex items-center gap-2.5 text-[#3F4742] min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate">{seg.category}</span>
            </span>
            <span className="font-mono text-xs font-semibold text-[#16191D] tabular-nums shrink-0">
              {seg.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
