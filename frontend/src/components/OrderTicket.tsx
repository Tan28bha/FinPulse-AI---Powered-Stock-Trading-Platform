import { useState } from 'react';
import { Zap } from 'lucide-react';
import type { OrderType, PortfolioHolding, StockPrice } from '../types/trading';

interface OrderTicketProps {
  stock: StockPrice | undefined;
  cashBalance: number;
  holding: PortfolioHolding | undefined;
  onSubmitOrder: (symbol: string, type: OrderType, quantity: number) => Promise<void>;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function OrderTicket({
  stock,
  cashBalance,
  holding,
  onSubmitOrder,
}: OrderTicketProps) {
  const [side, setSide] = useState<OrderType>('BUY');
  const [quantity, setQuantity] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);

  const ownedShares = holding?.quantity ?? 0;
  const price = stock?.price ?? 0;
  const estimatedTotal = price * quantity;

  const insufficientCash = side === 'BUY' && estimatedTotal > cashBalance;
  const insufficientShares = side === 'SELL' && quantity > ownedShares;
  const invalidQty = !Number.isInteger(quantity) || quantity < 1;

  const canSubmit = Boolean(stock) && !submitting && !invalidQty && !insufficientCash && !insufficientShares;

  const handlePlaceOrder = async () => {
    if (!stock || !canSubmit) return;
    setSubmitting(true);
    try {
      await onSubmitOrder(stock.symbol, side, quantity);
    } finally {
      setSubmitting(false);
    }
  };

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
