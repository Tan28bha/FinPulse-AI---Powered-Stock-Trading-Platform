import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { Navbar, type ActiveTab } from './components/Navbar';
import { Watchlist } from './components/Watchlist';
import { PriceChart } from './components/PriceChart';
import { OrderTicket } from './components/OrderTicket';
import { PortfolioView } from './components/PortfolioView';
import { OrdersView } from './components/OrdersView';
import { AddFundsModal } from './components/AddFundsModal';
import { ServicesStatusModal } from './components/ServicesStatusModal';
import { useMarketStream } from './hooks/useMarketStream';
import { api, ApiError } from './services/api';
import type {
  AuthResponse,
  NotificationItem,
  Order,
  OrderType,
  Portfolio,
  RiskAssessmentRecord,
  ServiceHealthItem,
  ToastMessage,
  UserProfile,
} from './types/trading';

const TOKEN_KEY = 'finpulse_access_token';
const USER_ID_KEY = 'finpulse_user_id';

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [userId, setUserId] = useState<string | null>(() => localStorage.getItem(USER_ID_KEY));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('terminal');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('AAPL');
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [assessments, setAssessments] = useState<RiskAssessmentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [servicesHealth, setServicesHealth] = useState<ServiceHealthItem[]>([]);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [showServicesModal, setShowServicesModal] = useState(false);
  const [syncingData, setSyncingData] = useState(false);
  const [showDeposit, setShowDeposit] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_ID_KEY);
    setToken(null);
    setUserId(null);
    setUser(null);
    setPortfolio(null);
    setOrders([]);
    setNotifications([]);
  }, []);

  const refreshServicesHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await api.checkAllServicesHealth();
      setServicesHealth(res);
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  const refreshAccountData = useCallback(
    async (authToken: string) => {
      setSyncingData(true);
      try {
        const [profileRes, portfolioRes, ordersRes, notifsRes] = await Promise.all([
          api.getMyProfile(authToken),
          api.getMyPortfolio(authToken),
          api.getMyOrders(authToken),
          api.getMyNotifications(authToken).catch(() => [] as NotificationItem[]),
        ]);
        setUser(profileRes);
        setUserId(profileRes.id);
        localStorage.setItem(USER_ID_KEY, profileRes.id);
        setPortfolio(portfolioRes);
        setOrders(ordersRes);
        setNotifications(notifsRes);
        api
          .getRiskAssessments(profileRes.id, authToken)
          .then(setAssessments)
          .catch(() => {});
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
          return;
        }
        pushToast(
          'error',
          'Sync Warning',
          err instanceof Error ? err.message : 'Unable to refresh account state'
        );
      } finally {
        setSyncingData(false);
      }
    },
    [handleLogout, pushToast]
  );

  useEffect(() => {
    if (token) {
      refreshAccountData(token);
      refreshServicesHealth();
      const healthTimer = window.setInterval(refreshServicesHealth, 15000);
      return () => window.clearInterval(healthTimer);
    }
  }, [token, refreshAccountData, refreshServicesHealth]);

  const {
    stocks,
    stockMap,
    metadataMap,
    history,
    flashes,
    wsConnected,
    error: marketError,
  } = useMarketStream(token, handleLogout);

  useEffect(() => {
    if (stocks.length > 0 && !stockMap[selectedSymbol]) {
      setSelectedSymbol(stocks[0].symbol);
    }
  }, [stocks, stockMap, selectedSymbol]);

  const handleAuthenticated = (auth: AuthResponse) => {
    localStorage.setItem(TOKEN_KEY, auth.accessToken);
    localStorage.setItem(USER_ID_KEY, auth.userid);
    setToken(auth.accessToken);
    setUserId(auth.userid);
    setUser({
      id: auth.userid,
      email: auth.email,
      firstName: auth.firstName,
      lastName: auth.lastName,
      walletBalance: auth.walletBalance,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    });
    pushToast('success', `Welcome back, ${auth.firstName}`, 'Connected to FinPulse Terminal');
  };

  const handlePlaceOrder = async (symbol: string, type: OrderType, quantity: number) => {
    if (!token) return;
    try {
      const order = await api.placeOrder({ symbol, type, quantity }, token);
      if (order.status === 'EXECUTED') {
        pushToast(
          'success',
          `${order.type} ${order.quantity} ${order.symbol} Executed`,
          `Settled @ $${order.price.toFixed(2)} (Total $${order.totalAmount.toFixed(2)})`
        );
      } else if (order.status === 'FLAGGED_FOR_REVIEW') {
        pushToast(
          'info',
          `Order Flagged for Review`,
          order.riskSummary ?? 'Held by Order Service after AI Risk assessment'
        );
      } else {
        pushToast('error', `Order ${order.status}`, order.failureReason ?? 'Execution failed');
      }

      await refreshAccountData(token);
      // Re-sync portfolio & notifications shortly after Kafka consumers settle
      window.setTimeout(() => {
        if (token) {
          api.getMyPortfolio(token).then(setPortfolio).catch(() => {});
          api.getMyNotifications(token).then(setNotifications).catch(() => {});
        }
      }, 1500);
    } catch (err) {
      pushToast(
        'error',
        'Order Rejected',
        err instanceof Error ? err.message : 'Unable to place order'
      );
    }
  };

  const handleDeposit = async (amount: number) => {
    if (!token || !userId) return;
    const updated = await api.addFunds(userId, amount, token);
    setUser(updated);
    pushToast('success', 'Funds Added', `Credited $${amount.toLocaleString()} to buying power`);
  };

  const handleMarkAllRead = async () => {
    if (!token) return;
    try {
      const updated = await api.markAllNotificationsRead(token);
      setNotifications(updated);
    } catch {
      // ignore
    }
  };

  if (!token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeStock = stockMap[selectedSymbol];
  const activeHolding = portfolio?.holdings.find((h) => h.symbol === selectedSymbol);

  return (
    <div className="app-shell">
      <Navbar
        user={user}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        wsConnected={wsConnected}
        services={servicesHealth}
        notifications={notifications}
        onMarkAllNotificationsRead={handleMarkAllRead}
        onOpenServicesModal={() => {
          refreshServicesHealth();
          setShowServicesModal(true);
        }}
        onOpenDeposit={() => setShowDeposit(true)}
        onLogout={handleLogout}
      />

      <main className="main-container">
        {marketError && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            Market service notice: {marketError}
          </div>
        )}

        {activeTab === 'terminal' && (
          <div className="terminal-grid">
            <Watchlist
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              flashes={flashes}
              onSelectSymbol={setSelectedSymbol}
            />
            <PriceChart
              stock={activeStock}
              metadata={metadataMap[selectedSymbol]}
              history={history[selectedSymbol] ?? []}
            />
            <OrderTicket
              token={token}
              stock={activeStock}
              cashBalance={user?.walletBalance ?? 0}
              holding={activeHolding}
              totalPortfolioValue={portfolio?.currentValue ?? 0}
              onSubmitOrder={handlePlaceOrder}
            />
          </div>
        )}

        {activeTab === 'portfolio' && (
          <PortfolioView
            token={token}
            portfolio={portfolio}
            stockMap={stockMap}
            cashBalance={user?.walletBalance ?? 0}
            loading={syncingData}
            onRefresh={() => token && refreshAccountData(token)}
            onTradeSymbol={(symbol) => {
              setSelectedSymbol(symbol);
              setActiveTab('terminal');
            }}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            token={token}
            orders={orders}
            assessments={assessments}
            loading={syncingData}
            onRefresh={() => token && refreshAccountData(token)}
          />
        )}
      </main>

      {showDeposit && (
        <AddFundsModal onClose={() => setShowDeposit(false)} onDeposit={handleDeposit} />
      )}

      {showServicesModal && (
        <ServicesStatusModal
          services={servicesHealth}
          checking={checkingHealth}
          onRefresh={refreshServicesHealth}
          onClose={() => setShowServicesModal(false)}
        />
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <div className="toast-title">{t.title}</div>
            {t.description && <div className="toast-desc">{t.description}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
