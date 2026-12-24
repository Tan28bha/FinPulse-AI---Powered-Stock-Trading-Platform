import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import type { Portfolio, PortfolioInsights, StockPrice } from '../types/trading';

interface PortfolioViewProps {
  token: string;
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
  token,
  portfolio,
  stockMap,
  cashBalance,
  loading,
  onRefresh,
  onTradeSymbol,
}: PortfolioViewProps) {
  const [insights, setInsights] = useState<PortfolioInsights | null>(null);
  const holdings = portfolio?.holdings ?? [];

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

  useEffect(() => {
    let cancelled = false;
    api
      .getPortfolioInsights(
        {
          cashBalance,
          totalInvested,
          currentValue: holdingsValue,
          holdings: liveHoldings.map((h) => ({
            symbol: h.symbol,
            quantity: h.quantity,
            currentValue: h.liveValue,
            invested: h.invested,
            pnlPercent: h.livePnlPercent,
          })),
        },
        token
      )
      .then((res) => {
        if (!cancelled) setInsights(res);
      })
      .catch(() => {
        if (!cancelled) setInsights(null);
      });

    return () => {
      cancelled = true;
    };
  }, [cashBalance, totalInvested, holdingsValue, holdings.length, token]);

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

      {insights && (
        <section className="ai-insights-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="panel-title">
              <Sparkles size={15} style={{ color: 'var(--accent)' }} />
              AI Portfolio Analytics (ai-service)
            </span>
            <span
              className={`status-pill mono ${
                insights.concentrationRisk === 'HIGH'
                  ? 'status-failed'
                  : insights.concentrationRisk === 'MEDIUM'
                    ? 'status-pending'
                    : 'status-executed'
              }`}
            >
              CONCENTRATION: {insights.concentrationRisk}
            </span>
          </div>

          <div className="ai-insights-grid">
            <div>
              <div className="kpi-label">Diversification Score</div>
              <div className="kpi-value mono" style={{ fontSize: '1.35rem', marginTop: 4 }}>
                {insights.diversificationScore} / 100
              </div>
              {insights.topHoldingSymbol && (
                <div className="kpi-sub mono">
                  Top: {insights.topHoldingSymbol} ({insights.topHoldingWeightPct}%)
                </div>
              )}
            </div>
            <div>
              <div className="kpi-label" style={{ marginBottom: 6 }}>
                Observations
              </div>
              <ul className="ai-risk-flags">
                {insights.insights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="kpi-label" style={{ marginBottom: 6 }}>
                Recommendations
              </div>
              <ul className="ai-risk-flags">
                {insights.recommendations.map((rec) => (
                  <li key={rec}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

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
