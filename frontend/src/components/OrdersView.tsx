import { useState } from 'react';
import { ListOrdered, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { api } from '../services/api';
import type { Order, OrderStatus, OrderType, RiskAssessmentRecord } from '../types/trading';

interface OrdersViewProps {
  token: string;
  orders: Order[];
  assessments: RiskAssessmentRecord[];
  loading: boolean;
  onRefresh: () => void;
}

const fmtCurrency = (val: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);

export function OrdersView({ token, orders, assessments, loading, onRefresh }: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [sideFilter, setSideFilter] = useState<'ALL' | OrderType>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (sideFilter !== 'ALL' && o.type !== sideFilter) return false;
    return true;
  });

  const handleInspectOrder = async (orderId: string) => {
    try {
      const fresh = await api.getOrderById(orderId, token);
      setSelectedOrder(fresh);
    } catch {
      const fallback = orders.find((o) => o.id === orderId) ?? null;
      setSelectedOrder(fallback);
    }
  };

  const handleReviewDecision = async (orderId: string, decision: 'approve' | 'reject') => {
    setReviewingId(orderId);
    try {
      if (decision === 'approve') {
        await api.approveFlaggedOrder(orderId, token);
      } else {
        await api.rejectFlaggedOrder(orderId, token);
      }
      onRefresh();
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <>
      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <span className="panel-title">
            <ListOrdered size={15} />
            Order Ledger ({filtered.length})
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div className="filter-bar">
              {(['ALL', 'EXECUTED', 'FLAGGED_FOR_REVIEW', 'FAILED', 'REJECTED', 'PENDING'] as const).map(
                (s) => (
                  <button
                    key={s}
                    type="button"
                    className={`filter-chip ${statusFilter === s ? 'active' : ''}`}
                    onClick={() => setStatusFilter(s)}
                  >
                    {s}
                  </button>
                )
              )}
            </div>

            <div className="filter-bar">
              {(['ALL', 'BUY', 'SELL'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  className={`filter-chip ${sideFilter === side ? 'active' : ''}`}
                  onClick={() => setSideFilter(side)}
                >
                  {side}
                </button>
              ))}
            </div>

            <button type="button" className="btn-trade-inline" onClick={onRefresh} disabled={loading}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={13} />
                Refresh
              </span>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">No orders match the current filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th className="num-col">Qty</th>
                  <th className="num-col">Exec Price</th>
                  <th className="num-col">Total</th>
                  <th>AI Risk</th>
                  <th>Status</th>
                  <th className="num-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ord) => {
                  const statusClass =
                    ord.status === 'EXECUTED'
                      ? 'status-executed'
                      : ord.status === 'FAILED' || ord.status === 'REJECTED'
                        ? 'status-failed'
                        : 'status-pending';

                  const riskClass =
                    ord.riskLevel === 'HIGH'
                      ? 'status-failed'
                      : ord.riskLevel === 'MEDIUM'
                        ? 'status-pending'
                        : 'status-executed';

                  return (
                    <tr key={ord.id}>
                      <td className="mono" style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                        {new Date(ord.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <strong>{ord.symbol}</strong>
                      </td>
                      <td>
                        <span className={`change-pill mono ${ord.type === 'BUY' ? 'pos-bg' : 'neg-bg'}`}>
                          {ord.type}
                        </span>
                      </td>
                      <td className="num-col mono">{ord.quantity}</td>
                      <td className="num-col mono">{fmtCurrency(ord.price)}</td>
                      <td className="num-col mono">{fmtCurrency(ord.totalAmount)}</td>
                      <td>
                        {ord.riskLevel ? (
                          <span className={`status-pill mono ${riskClass}`}>
                            {ord.riskLevel}
                            {ord.riskScore !== null && ord.riskScore !== undefined
                              ? ` (${ord.riskScore.toFixed(2)})`
                              : ''}
                          </span>
                        ) : (
                          <span className="mono" style={{ color: 'var(--text-muted)' }}>
                            —
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`status-pill ${statusClass}`}>{ord.status}</span>
                      </td>
                      <td className="num-col">
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {ord.status === 'FLAGGED_FOR_REVIEW' && (
                            <>
                              <button
                                type="button"
                                className="btn-trade-inline"
                                disabled={reviewingId === ord.id}
                                onClick={() => handleReviewDecision(ord.id, 'approve')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn-trade-inline"
                                disabled={reviewingId === ord.id}
                                onClick={() => handleReviewDecision(ord.id, 'reject')}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn-trade-inline"
                            onClick={() => handleInspectOrder(ord.id)}
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <span className="panel-title">
            <ShieldAlert size={15} style={{ color: 'var(--accent)' }} />
            AI Fraud &amp; Risk Assessment Audit Log ({assessments.length})
          </span>
        </div>

        {assessments.length === 0 ? (
          <div className="empty-state">
            No persisted risk assessments yet. Submit an order to record ML + Rule evaluations.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Assessed At</th>
                  <th>Order ID</th>
                  <th>Symbol</th>
                  <th className="num-col">Value</th>
                  <th className="num-col">Score (Rule / ML)</th>
                  <th>Risk</th>
                  <th>Action</th>
                  <th>Flags</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((a) => {
                  const riskClass =
                    a.riskLevel === 'HIGH'
                      ? 'status-failed'
                      : a.riskLevel === 'MEDIUM'
                        ? 'status-pending'
                        : 'status-executed';

                  return (
                    <tr key={a.eventId}>
                      <td className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {new Date(a.assessedAt).toLocaleString()}
                      </td>
                      <td className="mono" style={{ fontSize: '0.74rem' }}>
                        {a.orderId}
                      </td>
                      <td>
                        <strong>{a.symbol}</strong> ({a.orderType} {a.quantity})
                      </td>
                      <td className="num-col mono">{fmtCurrency(a.orderValue)}</td>
                      <td className="num-col mono">
                        {a.riskScore.toFixed(2)} ({a.ruleScore.toFixed(2)} / {a.modelScore.toFixed(2)})
                      </td>
                      <td>
                        <span className={`status-pill mono ${riskClass}`}>{a.riskLevel}</span>
                      </td>
                      <td className="mono" style={{ fontSize: '0.76rem' }}>
                        {a.action}
                      </td>
                      <td style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                        {a.flags.length > 0 ? a.flags.join(', ') : 'NONE'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedOrder && (
        <div className="modal-backdrop" onClick={() => setSelectedOrder(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Order Receipt</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="order-summary">
              <div className="summary-row">
                <span>Order ID</span>
                <span className="mono" style={{ fontSize: '0.74rem' }}>
                  {selectedOrder.id}
                </span>
              </div>
              <div className="summary-row">
                <span>Symbol / Side</span>
                <span className="mono">
                  {selectedOrder.symbol} • {selectedOrder.type}
                </span>
              </div>
              <div className="summary-row">
                <span>Quantity</span>
                <span className="mono">{selectedOrder.quantity}</span>
              </div>
              <div className="summary-row">
                <span>Execution Price</span>
                <span className="mono">{fmtCurrency(selectedOrder.price)}</span>
              </div>
              <div className="summary-row">
                <span>Status</span>
                <span className="mono">{selectedOrder.status}</span>
              </div>
              {selectedOrder.riskLevel && (
                <div className="summary-row">
                  <span>AI Risk</span>
                  <span className="mono">
                    {selectedOrder.riskLevel} ({selectedOrder.riskScore?.toFixed(2) ?? '—'}) •{' '}
                    {selectedOrder.riskAction}
                  </span>
                </div>
              )}
              {selectedOrder.riskSummary && (
                <div className="summary-row" style={{ flexDirection: 'column', gap: 4 }}>
                  <span>AI Reason</span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    {selectedOrder.riskSummary}
                  </span>
                </div>
              )}
              {selectedOrder.failureReason && (
                <div className="summary-row">
                  <span>Notes</span>
                  <span style={{ color: 'var(--red-bright)' }}>{selectedOrder.failureReason}</span>
                </div>
              )}
              <div className="summary-row total">
                <span>Total Amount</span>
                <span className="mono">{fmtCurrency(selectedOrder.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
