import { Activity, Briefcase, CandlestickChart, ListOrdered, LogOut, Plus, User } from 'lucide-react';
import type { UserProfile } from '../types/trading';

export type ActiveTab = 'terminal' | 'portfolio' | 'orders';

interface NavbarProps {
  user: UserProfile | null;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  wsConnected: boolean;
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
  onOpenDeposit,
  onLogout,
}: NavbarProps) {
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
