import { useState, useMemo } from 'react';
import { BarChart3, PieChart } from 'lucide-react';
import { Card, EmptyState } from '../ui/index.jsx';
import {
  formatCurrency,
  computeAnalyticsByPeriod,
  isSampleTransaction,
} from '../../utils/helpers.js';

const PERIODS = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
];

export default function TransactionAnalytics({ transactions }) {
  const [period, setPeriod] = useState('7d');
  const [hoveredDay, setHoveredDay] = useState(null);

  const realTransactions = useMemo(
    () => transactions.filter((tx) => !isSampleTransaction(tx)),
    [transactions]
  );
  const usingRealOnly = realTransactions.length > 0;
  const activeTransactions = usingRealOnly ? realTransactions : transactions;

  const analytics = useMemo(
    () => computeAnalyticsByPeriod(activeTransactions, period),
    [activeTransactions, period]
  );

  return (
    <section aria-label="Overall Transaction Analytics" className="space-y-4">
      {/* Section Header + Time Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-semibold" style={{ color: '#29332F' }}>
            Overall Transaction Analytics
          </h3>
          <span
            className="text-xs px-2.5 py-0.5 rounded-full font-medium"
            style={{
              backgroundColor: usingRealOnly ? '#DCE9DF' : '#F7F5EF',
              color: usingRealOnly ? '#173F35' : '#64716A',
              border: '1px solid #E7E9E5',
            }}
          >
            {usingRealOnly ? `Live records (${realTransactions.length})` : 'Sample data'}
          </span>
        </div>

        {/* Period Filter */}
        <div
          className="inline-flex rounded-lg p-1 border self-start sm:self-auto"
          style={{ backgroundColor: '#FFFFFF', borderColor: '#E7E9E5' }}
        >
          {PERIODS.map((p) => {
            const active = period === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPeriod(p.id);
                  setHoveredDay(null);
                }}
                className="px-3 py-1 rounded-md text-xs font-medium transition-colors"
                style={{
                  backgroundColor: active ? '#173F35' : 'transparent',
                  color: active ? '#FFFFFF' : '#64716A',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* A. Payment vs Credit Bar Chart */}
        <Card className="p-5 lg:col-span-2 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} style={{ color: '#173F35' }} />
              <h4 className="text-sm font-semibold" style={{ color: '#29332F' }}>
                Payment vs Credit
              </h4>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5" style={{ color: '#29332F' }}>
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: '#16A34A' }} />
                Payments
              </span>
              <span className="flex items-center gap-1.5" style={{ color: '#29332F' }}>
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: '#DC2626' }} />
                Credits
              </span>
            </div>
          </div>

          {analytics.dailySeries.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No activity in this period"
              description="Try switching to 30 Days or All Time, or record a new transaction."
            />
          ) : (
            <>
              <PaymentVsCreditChart
                series={analytics.dailySeries}
                hoveredDay={hoveredDay}
                onHoverDay={setHoveredDay}
              />
              {/* Hover / Summary Readout */}
              <div
                className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ borderColor: '#E7E9E5', color: '#64716A' }}
              >
                {hoveredDay ? (
                  <>
                    <span className="font-medium" style={{ color: '#29332F' }}>
                      {hoveredDay.label}
                    </span>
                    <div className="flex items-center gap-4">
                      <span style={{ color: '#16A34A' }}>
                        Payments: <strong>{formatCurrency(hoveredDay.payment)}</strong>
                      </span>
                      <span style={{ color: '#DC2626' }}>
                        Credits: <strong>{formatCurrency(hoveredDay.credit)}</strong>
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <span>Hover or tap a day to inspect</span>
                    <span>
                      Period total: <strong style={{ color: '#29332F' }}>{formatCurrency(analytics.totalAmount)}</strong>
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </Card>

        {/* B. Transaction Distribution Donut */}
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-4">
            <PieChart size={16} style={{ color: '#173F35' }} />
            <h4 className="text-sm font-semibold" style={{ color: '#29332F' }}>
              Transaction Distribution
            </h4>
          </div>

          {analytics.totalCount === 0 ? (
            <EmptyState
              icon={PieChart}
              title="No transactions"
              description="Distribution appears once transactions are recorded."
            />
          ) : (
            <div className="flex flex-col items-center gap-5 my-auto">
              <DistributionDonut
                paymentPct={analytics.paymentPct}
                creditPct={analytics.creditPct}
                totalAmount={analytics.totalAmount}
                totalCount={analytics.totalCount}
              />

              <div className="w-full space-y-2.5">
                <DistributionRow
                  label="Payments Received"
                  color="#16A34A"
                  bg="#F0FDF4"
                  amount={analytics.paymentTotal}
                  count={analytics.paymentCount}
                  pct={analytics.paymentPct}
                />
                <DistributionRow
                  label="Credits Given"
                  color="#DC2626"
                  bg="#FEF2F2"
                  amount={analytics.creditTotal}
                  count={analytics.creditCount}
                  pct={analytics.creditPct}
                />
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}

function PaymentVsCreditChart({ series, hoveredDay, onHoverDay }) {
  const maxVal = Math.max(
    100,
    ...series.map((d) => Math.max(d.payment, d.credit))
  );

  const chartHeight = 176;
  const topPad = 12;
  const bottomPad = 28;
  const plotHeight = chartHeight - topPad - bottomPad;
  const leftPad = 48;
  const colWidth = Math.max(44, Math.min(72, Math.floor(500 / series.length)));
  const svgWidth = Math.max(320, leftPad + series.length * colWidth + 12);

  const ticks = [0, 0.5, 1];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${svgWidth} ${chartHeight}`}
        className="w-full h-48 min-w-[300px]"
        role="img"
        aria-label="Bar chart comparing payments and credits over time"
      >
        {/* Horizontal gridlines */}
        {ticks.map((t) => {
          const y = topPad + plotHeight * (1 - t);
          const val = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line
                x1={leftPad}
                y1={y}
                x2={svgWidth - 8}
                y2={y}
                stroke="#E7E9E5"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={leftPad - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="#64716A"
              >
                {val >= 1000 ? `₹${(val / 1000).toFixed(1)}k` : `₹${val}`}
              </text>
            </g>
          );
        })}

        {/* Grouped Bars */}
        {series.map((item, idx) => {
          const groupX = leftPad + idx * colWidth + colWidth / 2;
          const barWidth = Math.min(14, colWidth * 0.28);
          const gap = 3;

          const paymentH = (item.payment / maxVal) * plotHeight;
          const creditH = (item.credit / maxVal) * plotHeight;
          const isHovered = hoveredDay?.dateKey === item.dateKey;

          return (
            <g
              key={item.dateKey}
              className="cursor-pointer"
              onMouseEnter={() => onHoverDay(item)}
              onClick={() => onHoverDay(item)}
            >
              {isHovered && (
                <rect
                  x={leftPad + idx * colWidth + 2}
                  y={topPad}
                  width={colWidth - 4}
                  height={plotHeight}
                  rx="4"
                  fill="#F7F5EF"
                />
              )}
              {/* Payment bar */}
              <rect
                x={groupX - barWidth - gap / 2}
                y={topPad + plotHeight - paymentH}
                width={barWidth}
                height={Math.max(item.payment > 0 ? 3 : 0, paymentH)}
                rx="3"
                fill="#16A34A"
              />
              {/* Credit bar */}
              <rect
                x={groupX + gap / 2}
                y={topPad + plotHeight - creditH}
                width={barWidth}
                height={Math.max(item.credit > 0 ? 3 : 0, creditH)}
                rx="3"
                fill="#DC2626"
              />
              {/* X-axis label */}
              <text
                x={groupX}
                y={chartHeight - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight={isHovered ? '600' : '400'}
                fill={isHovered ? '#173F35' : '#64716A'}
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DistributionDonut({ paymentPct, creditPct, totalAmount, totalCount }) {
  const size = 148;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const paymentArc = (paymentPct / 100) * circumference;
  const creditArc = (creditPct / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E7E9E5"
          strokeWidth={strokeWidth}
        />
        {creditPct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#DC2626"
            strokeWidth={strokeWidth}
            strokeDasharray={`${creditArc} ${circumference}`}
            strokeDashoffset={0}
          />
        )}
        {paymentPct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#16A34A"
            strokeWidth={strokeWidth}
            strokeDasharray={`${paymentArc} ${circumference}`}
            strokeDashoffset={-creditArc}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-xs font-medium" style={{ color: '#64716A' }}>
          {totalCount} {totalCount === 1 ? 'txn' : 'txns'}
        </span>
        <span className="text-sm font-bold leading-tight mt-0.5" style={{ color: '#29332F' }}>
          {formatCurrency(totalAmount)}
        </span>
      </div>
    </div>
  );
}

function DistributionRow({ label, color, bg, amount, count, pct }) {
  return (
    <div
      className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg"
      style={{ backgroundColor: bg }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
        <div className="min-w-0">
          <p className="text-xs font-medium truncate" style={{ color: '#29332F' }}>
            {label}
          </p>
          <p className="text-[11px]" style={{ color: '#64716A' }}>
            {count} {count === 1 ? 'record' : 'records'}
          </p>
        </div>
      </div>
      <div className="text-right flex-shrink-0">
        <p className="text-xs font-bold" style={{ color }}>
          {formatCurrency(amount)}
        </p>
        <p className="text-[11px] font-medium" style={{ color: '#64716A' }}>
          {pct}%
        </p>
      </div>
    </div>
  );
}
