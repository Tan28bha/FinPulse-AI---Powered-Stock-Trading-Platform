import type {
  AuthResponse,
  Order,
  OrderRequest,
  Portfolio,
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

  getMyPortfolio(token: string) {
    return request<Portfolio>('/api/v1/portfolio/me', { method: 'GET' }, token);
  },
};
