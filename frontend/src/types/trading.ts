export interface AuthResponse {
  userid: string;
  email: string;
  firstName: string;
  lastName: string;
  walletBalance: number;
  accessToken: string;
  refreshToken: string;
  tokenType: string;
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  walletBalance: number;
  status: 'ACTIVE' | 'SUSPENDED' | 'BLOCKED';
  createdAt: string;
}

export interface StockPrice {
  symbol: string;
  companyName: string;
  price: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  open: number;
  volume: number;
  timestamp: string;
}

export interface PricePoint {
  price: number;
  timestamp: string;
}

export type OrderType = 'BUY' | 'SELL';
export type OrderStatus = 'PENDING' | 'EXECUTED' | 'FAILED';

export interface Order {
  id: string;
  userId: string;
  symbol: string;
  type: OrderType;
  status: OrderStatus;
  quantity: number;
  price: number;
  totalAmount: number;
  failureReason: string | null;
  createdAt: string;
  executedAt: string | null;
}

export interface OrderRequest {
  symbol: string;
  type: OrderType;
  quantity: number;
}

export interface PortfolioHolding {
  symbol: string;
  quantity: number;
  averageBuyPrice: number;
  currentPrice: number;
  currentValue: number;
  invested: number;
  pnl: number;
  pnlPercent: number;
  isProfit: boolean;
}

export interface Portfolio {
  userId: string;
  totalInvested: number;
  currentValue: number;
  totalPnl: number;
  totalPnlPercent: number;
  isProfit: boolean;
  holdings: PortfolioHolding[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
