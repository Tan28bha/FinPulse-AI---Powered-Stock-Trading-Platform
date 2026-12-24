import type {
  AuthResponse,
  NotificationItem,
  Order,
  OrderRequest,
  OrderRiskAnalysis,
  Portfolio,
  PortfolioInsights,
  RiskAssessmentRecord,
  ServiceHealthItem,
  StockMetadata,
  StockPrice,
  UserProfile,
} from '../types/trading';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // non-JSON response
    }
  }

  if (!response.ok) {
    const msg =
      (data?.message as string) ||
      (data?.error as string) ||
      `Request failed (${response.status})`;
    throw new ApiError(msg, response.status);
  }

  return data as T;
}

const SERVICE_ENDPOINTS: Array<{
  id: string;
  name: string;
  port: number;
  protocol: string;
  path: string;
}> = [
  { id: 'gateway', name: 'API Gateway', port: 8080, protocol: 'HTTP / Reactive', path: '/service-health/gateway' },
  { id: 'user', name: 'User Service', port: 8081, protocol: 'REST / MySQL / Kafka', path: '/service-health/user' },
  { id: 'market', name: 'Market Data Service', port: 8082, protocol: 'REST / Redis / STOMP WS', path: '/service-health/market' },
  { id: 'order', name: 'Order Service', port: 8083, protocol: 'REST / Feign / Kafka', path: '/service-health/order' },
  { id: 'portfolio', name: 'Portfolio Service', port: 8084, protocol: 'REST / Kafka / MySQL', path: '/service-health/portfolio' },
  { id: 'notification', name: 'Notification Service', port: 8085, protocol: 'REST / Kafka Consumer', path: '/service-health/notification' },
  { id: 'ai', name: 'AI Risk Service', port: 8086, protocol: 'FastAPI / Python', path: '/service-health/ai' },
];

export const api = {
  register(payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    walletBalance?: number;
  }) {
    return request<AuthResponse>('/api/v1/users/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return request<AuthResponse>('/api/v1/users/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMyProfile(token: string) {
    return request<UserProfile>('/api/v1/users/me', { method: 'GET' }, token);
  },

  addFunds(userId: string, amount: number, token: string) {
    return request<UserProfile>(
      `/api/v1/users/${encodeURIComponent(userId)}/funds/add?amount=${encodeURIComponent(amount)}`,
      { method: 'POST' },
      token
    );
  },

  getAllStocks(token: string) {
    return request<StockPrice[]>('/api/v1/market/stocks', { method: 'GET' }, token);
  },

  getStockList(token: string) {
    return request<StockMetadata[]>('/api/v1/market/stocks/list', { method: 'GET' }, token);
  },

  getStockPrice(symbol: string, token: string) {
    return request<StockPrice>(
      `/api/v1/market/stocks/${encodeURIComponent(symbol)}`,
      { method: 'GET' },
      token
    );
  },

  placeOrder(payload: OrderRequest, token: string) {
    return request<Order>(
      '/api/v1/orders',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  getMyOrders(token: string) {
    return request<Order[]>('/api/v1/orders/my-orders', { method: 'GET' }, token);
  },

  getOrderById(orderId: string, token: string) {
    return request<Order>(`/api/v1/orders/${encodeURIComponent(orderId)}`, { method: 'GET' }, token);
  },

  approveFlaggedOrder(orderId: string, token: string) {
    return request<Order>(
      `/api/v1/orders/${encodeURIComponent(orderId)}/approve`,
      { method: 'POST' },
      token
    );
  },

  rejectFlaggedOrder(orderId: string, token: string) {
    return request<Order>(
      `/api/v1/orders/${encodeURIComponent(orderId)}/reject`,
      { method: 'POST' },
      token
    );
  },

  getRiskAssessments(userId: string, token: string) {
    return request<RiskAssessmentRecord[]>(
      `/api/v1/ai/assessments/user/${encodeURIComponent(userId)}`,
      { method: 'GET' },
      token
    );
  },

  getMyPortfolio(token: string) {
    return request<Portfolio>('/api/v1/portfolio/me', { method: 'GET' }, token);
  },

  getMyNotifications(token: string) {
    return request<NotificationItem[]>('/api/v1/notifications/my', { method: 'GET' }, token);
  },

  markAllNotificationsRead(token: string) {
    return request<NotificationItem[]>(
      '/api/v1/notifications/my/read-all',
      { method: 'POST' },
      token
    );
  },

  analyzeOrderRisk(
    payload: {
      symbol: string;
      type: string;
      quantity: number;
      price: number;
      cashBalance: number;
      currentHoldingQty: number;
      totalPortfolioValue: number;
      openPrice?: number;
      highPrice?: number;
      lowPrice?: number;
    },
    token: string
  ) {
    return request<OrderRiskAnalysis>(
      '/api/v1/ai/analyze-order',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  getPortfolioInsights(
    payload: {
      cashBalance: number;
      totalInvested: number;
      currentValue: number;
      holdings: Array<{
        symbol: string;
        quantity: number;
        currentValue: number;
        invested: number;
        pnlPercent: number;
      }>;
    },
    token: string
  ) {
    return request<PortfolioInsights>(
      '/api/v1/ai/portfolio-insights',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    );
  },

  async checkAllServicesHealth(): Promise<ServiceHealthItem[]> {
    return Promise.all(
      SERVICE_ENDPOINTS.map(async (svc) => {
        const started = performance.now();
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 2500);
          const res = await fetch(svc.path, { signal: controller.signal });
          window.clearTimeout(timer);
          const latencyMs = Math.round(performance.now() - started);
          if (!res.ok) {
            return { ...svc, status: 'DOWN' as const, latencyMs };
          }
          const body = (await res.json()) as { status?: string };
          return {
            ...svc,
            status: body.status === 'UP' ? ('UP' as const) : ('DOWN' as const),
            latencyMs,
          };
        } catch {
          return { ...svc, status: 'DOWN' as const, latencyMs: null };
        }
      })
    );
  },
};
