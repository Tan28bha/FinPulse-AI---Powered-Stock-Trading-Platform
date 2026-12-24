import { RefreshCw, Server, X } from 'lucide-react';
import type { ServiceHealthItem } from '../types/trading';

interface ServicesStatusModalProps {
  services: ServiceHealthItem[];
  checking: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export function ServicesStatusModal({
  services,
  checking,
  onRefresh,
  onClose,
}: ServicesStatusModalProps) {
  const onlineCount = services.filter((s) => s.status === 'UP').length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Server size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>Microservices Mesh</h2>
              <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                {onlineCount}/{services.length} services connected
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn-trade-inline" onClick={onRefresh} disabled={checking}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <RefreshCw size={12} />
                {checking ? 'Checking...' : 'Ping All'}
              </span>
            </button>
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="service-grid">
          {services.map((svc) => (
            <div key={svc.id} className="service-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                  {svc.name}{' '}
                  <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                    :{svc.port}
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {svc.protocol}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {svc.latencyMs !== null && (
                  <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {svc.latencyMs} ms
                  </span>
                )}
                <span
                  className={`status-pill ${svc.status === 'UP' ? 'status-executed' : 'status-failed'}`}
                >
                  {svc.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
