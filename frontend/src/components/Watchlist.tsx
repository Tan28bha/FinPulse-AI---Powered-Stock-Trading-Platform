import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Search, TrendingUp } from 'lucide-react';
import type { StockPrice } from '../types/trading';
import type { TickDirection } from '../hooks/useMarketStream';

interface WatchlistProps {
  stocks: StockPrice[];
  selectedSymbol: string;
  flashes: Record<string, TickDirection>;
  onSelectSymbol: (symbol: string) => void;
}

const fmtPrice = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function Watchlist({
  stocks,
  selectedSymbol,
  flashes,
  onSelectSymbol,
}: WatchlistProps) {
  const [query, setQuery] = useState('');

  const filtered = stocks.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return s.symbol.toLowerCase().includes(q) || s.companyName.toLowerCase().includes(q);
  });

  return (
    <aside className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <TrendingUp size={15} />
          Market Watchlist
        </span>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {stocks.length} tickers
        </span>
      </div>

      <div className="search-box">
        <div className="search-input-wrap">
          <Search size={14} />
          <input
            type="text"
            placeholder="Filter symbol or company..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="watchlist-items">
        {filtered.length === 0 ? (
          <div className="empty-state">No matching stocks</div>
        ) : (
          filtered.map((stock) => {
            const isUp = stock.change >= 0;
            const flash = flashes[stock.symbol];
            const flashClass =
              flash === 'up' ? 'flash-up' : flash === 'down' ? 'flash-down' : '';

            return (
              <button
                key={stock.symbol}
                type="button"
                className={`watchlist-row ${selectedSymbol === stock.symbol ? 'selected' : ''} ${flashClass}`}
                onClick={() => onSelectSymbol(stock.symbol)}
              >
                <div>
                  <div className="ticker-symbol">{stock.symbol}</div>
                  <div className="ticker-company">{stock.companyName}</div>
                </div>
                <div className="ticker-right">
                  <div className="ticker-price mono">{fmtPrice(stock.price)}</div>
                  <div className={`change-pill mono ${isUp ? 'pos-bg' : 'neg-bg'}`}>
                    {isUp ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                    {isUp ? '+' : ''}
                    {stock.changePercent.toFixed(2)}%
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
