import { useState } from 'react';
import type { PricePoint, StockMetadata, StockPrice } from '../types/trading';

interface PriceChartProps {
  stock: StockPrice | undefined;
  metadata: StockMetadata | undefined;
  history: PricePoint[];
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function PriceChart({ stock, metadata, history }: PriceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!stock) {
    return (
      <section className="panel">
        <div className="empty-state">Select a stock from the watchlist to view live chart data.</div>
      </section>
    );
  }

  const points =
    history.length >= 2
      ? history
      : [
          { price: stock.open, timestamp: stock.timestamp },
          { price: stock.price, timestamp: stock.timestamp },
        ];

  const prices = points.map((p) => p.price);
  const minRaw = Math.min(...prices);
  const maxRaw = Math.max(...prices);
  const padding = Math.max((maxRaw - minRaw) * 0.18, 0.25);
  const minVal = minRaw - padding;
  const maxVal = maxRaw + padding;
  const range = maxVal - minVal || 1;

  const W = 720;
  const H = 250;

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? W : (idx / (points.length - 1)) * W;
    const y = H - ((p.price - minVal) / range) * H;
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${W} ${H} L 0 ${H} Z`;

  const isPositive = stock.change >= 0;
  const strokeColor = isPositive ? '#10b981' : '#f43f5e';
  const activeCoord =
    hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : coords[coords.length - 1];

  const gridLevels = [0.2, 0.4, 0.6, 0.8].map((ratio) => {
    const y = ratio * H;
    const val = maxVal - ratio * range;
    return { y, val };
  });

  return (
    <section className="panel">
      <div className="chart-header">
        <div>
          <div className="chart-symbol-row">
            <span className="chart-symbol">{stock.symbol}</span>
            <span className="chart-company">{stock.companyName}</span>
            {metadata && (
              <span className="brand-tag mono">
                {metadata.exchange} • {metadata.currency}
              </span>
            )}
          </div>
          <div className="chart-price-block">
            <span className="chart-live-price mono">{fmtCurrency(stock.price)}</span>
            <span className={`change-pill mono ${isPositive ? 'pos-bg' : 'neg-bg'}`}>
              {isPositive ? '+' : ''}
              {stock.change.toFixed(2)} ({isPositive ? '+' : ''}
              {stock.changePercent.toFixed(2)}%)
            </span>
          </div>
        </div>

        <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {points.length} live ticks • Updated{' '}
          {new Date(stock.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}
        </div>
      </div>

      <div className="chart-canvas-wrap">
        {activeCoord && (
          <div className="chart-tooltip mono">
            <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
              {fmtCurrency(activeCoord.point.price)}
            </span>{' '}
            <span style={{ color: 'var(--text-muted)' }}>
              @{' '}
              {new Date(activeCoord.point.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="chart-svg"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const idx = Math.round(relX * (coords.length - 1));
            setHoverIdx(idx);
          }}
        >
          <defs>
            <linearGradient id={`grad-${stock.symbol}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {gridLevels.map((g) => (
            <g key={g.y}>
              <line
                x1={0}
                y1={g.y}
                x2={W}
                y2={g.y}
                stroke="rgba(148,163,184,0.10)"
                strokeDasharray="4 4"
              />
              <text
                x={4}
                y={g.y - 4}
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {g.val.toFixed(2)}
              </text>
            </g>
          ))}

          <path d={areaPath} fill={`url(#grad-${stock.symbol})`} />
          <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.4" />

          {activeCoord && (
            <>
              <line
                x1={activeCoord.x}
                y1={0}
                x2={activeCoord.x}
                y2={H}
                stroke="rgba(148,163,184,0.28)"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={4.5}
                fill={strokeColor}
                stroke="#070b12"
                strokeWidth="2"
              />
            </>
          )}
        </svg>
      </div>

      <div className="stats-grid">
        <div className="stat-cell">
          <div className="stat-label">Open</div>
          <div className="stat-val mono">{fmtCurrency(stock.open)}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Session High</div>
          <div className="stat-val mono pos">{fmtCurrency(stock.high)}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Session Low</div>
          <div className="stat-val mono neg">{fmtCurrency(stock.low)}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Session Change</div>
          <div className={`stat-val mono ${isPositive ? 'pos' : 'neg'}`}>
            {isPositive ? '+' : ''}
            {fmtCurrency(stock.change)}
          </div>
        </div>
      </div>
    </section>
  );
}
