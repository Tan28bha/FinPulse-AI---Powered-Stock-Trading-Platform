import { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { Navbar, type ActiveTab } from './components/Navbar';
import { Watchlist } from './components/Watchlist';
import { PriceChart } from './components/PriceChart';
import { OrderTicket } from './components/OrderTicket';
import { PortfolioView } from './components/PortfolioView';
import { OrdersView } from './components/OrdersView';
import { AddFundsModal } from './components/AddFundsModal';
import { useMarketStream } from './hooks/useMarketStream';
import { api, ApiError } from './services/api';
import type {
  AuthResponse,
  Order,
  OrderType,
  Portfolio,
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
  }, []);

  const refreshAccountData = useCallback(
    async (authToken: string) => {
      setSyncingData(true);
      try {
        const [profileRes, portfolioRes, ordersRes] = await Promise.all([
          api.getMyProfile(authToken),
          api.getMyPortfolio(authToken),
          api.getMyOrders(authToken),
        ]);
        setUser(profileRes);
        setUserId(profileRes.id);
        localStorage.setItem(USER_ID_KEY, profileRes.id);
        setPortfolio(portfolioRes);
        setOrders(ordersRes);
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
    }
  }, [token, refreshAccountData]);

  const { stocks, stockMap, history, flashes, wsConnected, error: marketError } =
    useMarketStream(token, handleLogout);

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
      } else {
        pushToast('error', `Order ${order.status}`, order.failureReason ?? 'Execution failed');
      }

      await refreshAccountData(token);
      // Re-sync portfolio shortly after Kafka consumer settles holding
      window.setTimeout(() => {
        if (token) {
          api
            .getMyPortfolio(token)
            .then(setPortfolio)
            .catch(() => {});
        }
      }, 1200);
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
            <PriceChart stock={activeStock} history={history[selectedSymbol] ?? []} />
            <OrderTicket
              stock={activeStock}
              cashBalance={user?.walletBalance ?? 0}
              holding={activeHolding}
              onSubmitOrder={handlePlaceOrder}
            />
          </div>
        )}

        {activeTab === 'portfolio' && (
          <PortfolioView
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
            orders={orders}
            loading={syncingData}
            onRefresh={() => token && refreshAccountData(token)}
          />
        )}
      </main>

      {showDeposit && (
        <AddFundsModal onClose={() => setShowDeposit(false)} onDeposit={handleDeposit} />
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
