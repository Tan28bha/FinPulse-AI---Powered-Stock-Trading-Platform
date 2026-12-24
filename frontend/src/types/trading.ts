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

export interface StockMetadata {
  symbol: string;
  companyName: string;
  initialPrice: number;
  exchange: string;
  currency: string;
  active: boolean;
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
export type OrderStatus = 'PENDING' | 'FLAGGED_FOR_REVIEW' | 'EXECUTED' | 'FAILED' | 'REJECTED';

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
  riskScore?: number | null;
  riskLevel?: string | null;
  riskAction?: string | null;
  riskFlags?: string | null;
  riskSummary?: string | null;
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

export interface NotificationItem {
  id: string;
  userId: string;
  category: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface OrderRiskAnalysis {
  symbol: string;
  riskScore: number;
  ruleScore?: number;
  modelScore?: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  action?: 'ALLOW' | 'MONITOR' | 'FLAG_FOR_REVIEW';
  anomalyDetected: boolean;
  flags: string[];
  reasons?: string[];
  summary: string;
}

export interface RiskAssessmentRecord {
  eventId: string;
  orderId: string;
  userId: string;
  symbol: string;
  orderType: OrderType;
  quantity: number;
  price: number;
  orderValue: number;
  riskScore: number;
  ruleScore: number;
  modelScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  action: string;
  flags: string[];
  reasons: string[];
  assessedAt: string;
}

export interface PortfolioInsights {
  diversificationScore: number;
  concentrationRisk: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH';
  topHoldingSymbol: string | null;
  topHoldingWeightPct: number;
  insights: string[];
  recommendations: string[];
}

export interface ServiceHealthItem {
  id: string;
  name: string;
  port: number;
  protocol: string;
  status: 'UP' | 'DOWN';
  latencyMs: number | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
