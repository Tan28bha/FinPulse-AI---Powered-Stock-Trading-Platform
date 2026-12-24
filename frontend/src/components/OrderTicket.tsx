import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { api } from '../services/api';
import type { OrderRiskAnalysis, OrderType, PortfolioHolding, StockPrice } from '../types/trading';

interface OrderTicketProps {
  token: string;
  stock: StockPrice | undefined;
  cashBalance: number;
  holding: PortfolioHolding | undefined;
  totalPortfolioValue: number;
  onSubmitOrder: (symbol: string, type: OrderType, quantity: number) => Promise<void>;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function OrderTicket({
  token,
  stock,
  cashBalance,
  holding,
  totalPortfolioValue,
  onSubmitOrder,
}: OrderTicketProps) {
  const [side, setSide] = useState<OrderType>('BUY');
  const [quantity, setQuantity] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [risk, setRisk] = useState<OrderRiskAnalysis | null>(null);

  const ownedShares = holding?.quantity ?? 0;
  const price = stock?.price ?? 0;
  const estimatedTotal = price * quantity;

  const insufficientCash = side === 'BUY' && estimatedTotal > cashBalance;
  const insufficientShares = side === 'SELL' && quantity > ownedShares;
  const invalidQty = !Number.isInteger(quantity) || quantity < 1;

  const canSubmit =
    Boolean(stock) && !submitting && !invalidQty && !insufficientCash && !insufficientShares;

  useEffect(() => {
    if (!stock || quantity < 1) {
      setRisk(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .analyzeOrderRisk(
          {
            symbol: stock.symbol,
            type: side,
            quantity,
            price: stock.price,
            cashBalance,
            currentHoldingQty: ownedShares,
            totalPortfolioValue,
            openPrice: stock.open,
            highPrice: stock.high,
            lowPrice: stock.low,
          },
          token
        )
        .then((res) => {
          if (!cancelled) setRisk(res);
        })
        .catch(() => {
          if (!cancelled) setRisk(null);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [stock?.symbol, stock?.price, side, quantity, cashBalance, ownedShares, totalPortfolioValue, token]);

  const handlePlaceOrder = async () => {
    if (!stock || !canSubmit) return;
    setSubmitting(true);
    try {
      await onSubmitOrder(stock.symbol, side, quantity);
    } finally {
      setSubmitting(false);
    }
  };

  const riskBadgeClass =
    risk?.riskLevel === 'HIGH'
      ? 'status-failed'
      : risk?.riskLevel === 'MEDIUM'
        ? 'status-pending'
        : 'status-executed';

  return (
    <aside className="panel">
      <div className="panel-header">
        <span className="panel-title">
          <Zap size={15} />
          Order Execution
        </span>
        <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent)' }}>
          {stock ? `${stock.symbol} MARKET` : 'NO SYMBOL'}
        </span>
      </div>

      <div className="ticket-body">
        <div className="side-toggle">
          <button
            type="button"
            className={`side-btn ${side === 'BUY' ? 'active-buy' : ''}`}
            onClick={() => setSide('BUY')}
          >
            BUY
          </button>
          <button
            type="button"
            className={`side-btn ${side === 'SELL' ? 'active-sell' : ''}`}
            onClick={() => setSide('SELL')}
          >
            SELL
          </button>
        </div>

        <div className="field-group">
          <div className="field-label-row">
            <span>Shares</span>
            <span className="mono">
              {side === 'BUY'
                ? `Cash: ${fmtCurrency(cashBalance)}`
                : `Owned: ${ownedShares} sh`}
            </span>
          </div>

          <div className="qty-input-row">
            <button
              type="button"
              className="qty-step"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              −
            </button>
            <input
              type="number"
              min={1}
              step={1}
              className="qty-input mono"
              value={quantity}
              onChange={(e) => {
                const parsed = parseInt(e.target.value, 10);
                setQuantity(Number.isNaN(parsed) ? 0 : Math.max(0, parsed));
              }}
            />
            <button
              type="button"
              className="qty-step"
              onClick={() => setQuantity((q) => q + 1)}
            >
              +
            </button>
          </div>

          <div className="preset-row">
            {side === 'BUY'
              ? [1, 5, 10, 25].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="preset-btn mono"
                    onClick={() => setQuantity(preset)}
                  >
                    {preset} sh
                  </button>
                ))
              : [0.25, 0.5, 0.75, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className="preset-btn mono"
                    disabled={ownedShares === 0}
                    onClick={() =>
                      setQuantity(Math.max(1, Math.floor(ownedShares * pct)))
                    }
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                ))}
          </div>
        </div>

        <div className="order-summary">
          <div className="summary-row">
            <span>Order Type</span>
            <span className="mono">MARKET</span>
          </div>
          <div className="summary-row">
            <span>Market Price</span>
            <span className="mono">{stock ? fmtCurrency(price) : '—'}</span>
          </div>
          <div className="summary-row">
            <span>Quantity</span>
            <span className="mono">{quantity}</span>
          </div>
          <div className="summary-row total">
            <span>Estimated {side === 'BUY' ? 'Cost' : 'Proceeds'}</span>
            <span className="mono">{fmtCurrency(estimatedTotal)}</span>
          </div>
        </div>

        {risk && (
          <div className="ai-risk-box">
            <div className="ai-risk-head">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {risk.anomalyDetected ? (
                  <ShieldAlert size={14} style={{ color: 'var(--red-bright)' }} />
                ) : (
                  <ShieldCheck size={14} style={{ color: 'var(--accent)' }} />
                )}
                AI Risk Guard
              </span>
              <span className={`status-pill mono ${riskBadgeClass}`}>
                {risk.riskLevel} ({risk.riskScore.toFixed(2)})
              </span>
            </div>
            {(risk.ruleScore !== undefined || risk.modelScore !== undefined || risk.action) && (
              <div
                className="mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.7rem',
                  color: 'var(--text-muted)',
                }}
              >
                <span>
                  Rule {risk.ruleScore?.toFixed(2) ?? '—'} • ML {risk.modelScore?.toFixed(2) ?? '—'}
                </span>
                <span>{risk.action ?? ''}</span>
              </div>
            )}
            <ul className="ai-risk-flags">
              {(risk.reasons && risk.reasons.length > 0 ? risk.reasons : risk.flags).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {insufficientCash && (
          <div className="warning-banner">
            Insufficient buying power. Reduce quantity or deposit funds.
          </div>
        )}
        {insufficientShares && (
          <div className="warning-banner">
            You currently hold {ownedShares} share{ownedShares === 1 ? '' : 's'} of{' '}
            {stock?.symbol}.
          </div>
        )}

        <button
          type="button"
          className={`submit-order-btn ${side === 'BUY' ? 'buy' : 'sell'}`}
          disabled={!canSubmit}
          onClick={handlePlaceOrder}
        >
          {submitting
            ? 'Executing Order...'
            : `${side} ${quantity} ${stock?.symbol ?? ''} @ Market`}
        </button>
      </div>
    </aside>
  );
}
