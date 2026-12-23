import { useState } from 'react';
import { X } from 'lucide-react';

interface AddFundsModalProps {
  onClose: () => void;
  onDeposit: (amount: number) => Promise<void>;
}

export function AddFundsModal({ onClose, onDeposit }: AddFundsModalProps) {
  const [amount, setAmount] = useState('5000');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onDeposit(val);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to deposit funds');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Deposit Buying Power</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="preset-row">
            {[1000, 5000, 10000, 25000].map((preset) => (
              <button
                key={preset}
                type="button"
                className="preset-btn mono"
                onClick={() => setAmount(String(preset))}
              >
                +${preset.toLocaleString()}
              </button>
            ))}
          </div>

          <div>
            <label className="form-label">Amount (USD)</label>
            <input
              type="number"
              min={1}
              step="0.01"
              className="form-input mono"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Crediting Wallet...' : 'Confirm Deposit'}
          </button>
        </form>
      </div>
    </div>
  );
}
