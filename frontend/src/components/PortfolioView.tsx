import { RefreshCw, TrendingUp } from 'lucide-react';
import type { Portfolio, StockPrice } from '../types/trading';

interface PortfolioViewProps {
  portfolio: Portfolio | null;
  stockMap: Record<string, StockPrice>;
  cashBalance: number;
  loading: boolean;
  onRefresh: () => void;
  onTradeSymbol: (symbol: string) => void;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function PortfolioView({
  portfolio,
  stockMap,
  cashBalance,
  loading,
  onRefresh,
  onTradeSymbol,
}: PortfolioViewProps) {
  const holdings = portfolio?.holdings ?? [];

  // Recompute live valuation using WebSocket prices when available
  const liveHoldings = holdings.map((h) => {
    const livePrice = stockMap[h.symbol]?.price ?? h.currentPrice;
    const currentValue = livePrice * h.quantity;
    const pnl = currentValue - h.invested;
    const pnlPercent = h.invested > 0 ? (pnl / h.invested) * 100 : 0;
    return {
      ...h,
      livePrice,
      liveValue: currentValue,
      livePnl: pnl,
      livePnlPercent: pnlPercent,
    };
  });

  const totalInvested = liveHoldings.reduce((acc, h) => acc + h.invested, 0);
  const holdingsValue = liveHoldings.reduce((acc, h) => acc + h.liveValue, 0);
  const totalPnl = holdingsValue - totalInvested;
  const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
  const netEquity = cashBalance + holdingsValue;
  const isProfit = totalPnl >= 0;

  return (
    <div>
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Net Account Equity</div>
          <div className="kpi-value mono">{fmtCurrency(netEquity)}</div>
          <div className="kpi-sub mono">Cash + Market Value</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Holdings Market Value</div>
          <div className="kpi-value mono">{fmtCurrency(holdingsValue)}</div>
          <div className="kpi-sub mono">Cost basis {fmtCurrency(totalInvested)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Unrealized P&amp;L</div>
          <div className={`kpi-value mono ${isProfit ? 'pos' : 'neg'}`}>
            {isProfit ? '+' : ''}
            {fmtCurrency(totalPnl)}
          </div>
          <div className={`kpi-sub mono ${isProfit ? 'pos' : 'neg'}`}>
            {isProfit ? '+' : ''}
            {totalPnlPct.toFixed(2)}% overall return
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Available Cash</div>
          <div className="kpi-value mono">{fmtCurrency(cashBalance)}</div>
          <div className="kpi-sub mono">{liveHoldings.length} active positions</div>
        </div>
      </div>

      <section className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <TrendingUp size={15} />
            Current Positions (Live Marked-to-Market)
          </span>
          <button type="button" className="btn-trade-inline" onClick={onRefresh} disabled={loading}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <RefreshCw size={13} />
              {loading ? 'Refreshing...' : 'Sync Portfolio'}
            </span>
          </button>
        </div>

        {liveHoldings.length === 0 ? (
          <div className="empty-state">
            You do not hold any positions yet. Switch to the Terminal tab to place your first BUY
            order.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th className="num-col">Shares</th>
                  <th className="num-col">Avg Buy</th>
                  <th className="num-col">Live Price</th>
                  <th className="num-col">Invested</th>
                  <th className="num-col">Market Value</th>
                  <th className="num-col">Unrealized P&amp;L</th>
                  <th className="num-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {liveHoldings.map((h) => {
                  const rowUp = h.livePnl >= 0;
                  return (
                    <tr key={h.symbol}>
                      <td>
                        <strong>{h.symbol}</strong>
                      </td>
                      <td className="num-col mono">{h.quantity}</td>
                      <td className="num-col mono">{fmtCurrency(h.averageBuyPrice)}</td>
                      <td className="num-col mono">{fmtCurrency(h.livePrice)}</td>
                      <td className="num-col mono">{fmtCurrency(h.invested)}</td>
                      <td className="num-col mono">{fmtCurrency(h.liveValue)}</td>
                      <td className={`num-col mono ${rowUp ? 'pos' : 'neg'}`}>
                        {rowUp ? '+' : ''}
                        {fmtCurrency(h.livePnl)} ({rowUp ? '+' : ''}
                        {h.livePnlPercent.toFixed(2)}%)
                      </td>
                      <td className="num-col">
                        <button
                          type="button"
                          className="btn-trade-inline"
                          onClick={() => onTradeSymbol(h.symbol)}
                        >
                          Trade
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
