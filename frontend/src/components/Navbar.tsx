import { useState } from 'react';
import {
  Activity,
  Bell,
  Briefcase,
  CandlestickChart,
  CheckCheck,
  ListOrdered,
  LogOut,
  Plus,
  Server,
  User,
} from 'lucide-react';
import type { NotificationItem, ServiceHealthItem, UserProfile } from '../types/trading';

export type ActiveTab = 'terminal' | 'portfolio' | 'orders';

interface NavbarProps {
  user: UserProfile | null;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  wsConnected: boolean;
  services: ServiceHealthItem[];
  notifications: NotificationItem[];
  onMarkAllNotificationsRead: () => void;
  onOpenServicesModal: () => void;
  onOpenDeposit: () => void;
  onLogout: () => void;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function Navbar({
  user,
  activeTab,
  onSelectTab,
  wsConnected,
  services,
  notifications,
  onMarkAllNotificationsRead,
  onOpenServicesModal,
  onOpenDeposit,
  onLogout,
}: NavbarProps) {
  const [showNotifs, setShowNotifs] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const upCount = services.filter((s) => s.status === 'UP').length;

  return (
    <header className="navbar">
      <div className="brand">
        <div className="brand-icon">
          <Activity size={18} strokeWidth={2.5} />
        </div>
        <span className="brand-name">FinPulse</span>
        <span className="brand-tag">Pro</span>
      </div>

      <nav className="nav-tabs" aria-label="Main navigation">
        <button
          type="button"
          className={`nav-tab ${activeTab === 'terminal' ? 'active' : ''}`}
          onClick={() => onSelectTab('terminal')}
        >
          <CandlestickChart size={15} />
          Terminal
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'portfolio' ? 'active' : ''}`}
          onClick={() => onSelectTab('portfolio')}
        >
          <Briefcase size={15} />
          Portfolio
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => onSelectTab('orders')}
        >
          <ListOrdered size={15} />
          Orders
        </button>
      </nav>

      <div className="nav-right">
        <button
          type="button"
          className="mesh-btn mono"
          onClick={onOpenServicesModal}
          title="Inspect connected microservices"
        >
          <Server size={13} />
          {upCount}/{services.length} UP
        </button>

        <span className={`stream-badge ${wsConnected ? 'live' : 'polling'}`}>
          <span className="pulse-dot" />
          {wsConnected ? 'LIVE WS' : 'POLLING'}
        </span>

        <div className="cash-pill">
          <div>
            <div className="cash-label">Buying Power</div>
            <div className="cash-value mono">
              {user ? currencyFmt.format(user.walletBalance) : '—'}
            </div>
          </div>
          <button type="button" className="btn-deposit" onClick={onOpenDeposit}>
            <Plus size={13} />
            Deposit
          </button>
        </div>

        <div className="notif-wrapper">
          <button
            type="button"
            className="btn-icon"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Notifications"
            title="Kafka Notifications"
            onClick={() => setShowNotifs((v) => !v)}
          >
            <Bell size={16} />
          </button>
          {unreadCount > 0 && <span className="notif-badge mono">{unreadCount}</span>}

          {showNotifs && (
            <div className="notif-popover">
              <div className="panel-header">
                <span className="panel-title">
                  <Bell size={14} />
                  Notifications ({notifications.length})
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="btn-trade-inline"
                    onClick={onMarkAllNotificationsRead}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <CheckCheck size={12} />
                      Mark read
                    </span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px 16px' }}>
                  No Kafka events yet. Registering or placing orders generates live notifications.
                </div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`notif-item ${n.read ? '' : 'unread'}`}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                      }}
                    >
                      <span>{n.title}</span>
                      <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {new Date(n.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                      {n.message}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="user-pill">
          <User size={14} />
          <span>{user ? `${user.firstName} ${user.lastName}` : 'Trader'}</span>
        </div>

        <button
          type="button"
          className="btn-icon"
          title="Sign out"
          aria-label="Sign out"
          onClick={onLogout}
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  );
}
