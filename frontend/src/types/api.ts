export type Mode = 'large' | 'short';
export type LanguageHint = 'hi_en' | 'hi' | 'en';
export type FieldState = 'filled' | 'needs_check' | 'blank';

export interface LoginRequest {
  phone: string;
  pin: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  businessId: string;
}

export interface Candidate {
  value: string;
  label?: string;
  confidence?: number;
}

export interface ActionItemSpec {
  productId?: string | null;
  productName?: string | null;
  quantityBase?: string | null;
  unit?: string | null;
  pricePerUnit?: string | null;
  lineTotal?: string | null;
  resolvedProductId?: string | null;
  candidates?: Candidate[];
}

export interface ActionSpec {
  type: string;
  description?: string;
  customerId?: string | null;
  customerName?: string | null;
  deliveryDate?: string | null;
  items?: ActionItemSpec[];
  productId?: string | null;
  productName?: string | null;
  quantityBase?: string | null;
  unit?: string | null;
  candidates?: Record<string, Candidate[]>;
  warnings?: string[];
  [key: string]: unknown;
}

export interface PipelineParse {
  intent?: string;
  mode?: Mode;
  languageHint?: LanguageHint;
  actions?: ActionSpec[];
  warnings?: string[];
  confidence?: number;
}

export interface PendingPatch {
  expectedVersion: number;
  payload?: Record<string, unknown>;
  summary?: string;
}

export interface PendingOut {
  id: string;
  businessId: string;
  version: number;
  status: 'pending' | 'confirmed' | 'rejected';
  payload: Record<string, unknown>;
  summary?: string | null;
  confidenceSummary?: Record<string, unknown>;
  fieldStates?: Record<string, FieldState>;
  candidateSelections?: Record<string, string>;
  createdAt?: string;
  updatedAt?: string;
}

export interface CommitOut {
  id: string;
  businessId: string;
  status: 'active' | 'undone';
  summary?: string | null;
  undoDeadline?: string | null;
  createdAt?: string;
  [key: string]: unknown;
}

export interface PipelineResponse {
  transcript: string;
  parse: PipelineParse;
  pending?: PendingOut | null;
  results?: unknown;
  warnings?: string[];
  autoConfirmed?: boolean;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface InventoryItem {
  productId: string;
  name: string;
  variant?: string | null;
  price?: string | null;
  brand?: string | null;
  category?: string | null;
  onHand: string;
  reserved: string;
  available: string;
  low: boolean;
}

export type OrderPriority = 'high' | 'medium' | 'low';
export type PaymentStatus = 'paid' | 'cod';

export interface Order {
  id: string;
  orderNumber?: number | string;
  priority?: OrderPriority | string;
  paymentStatus?: PaymentStatus | string;
  status?: string;
  customerId?: string;
  customerName?: string | null;
  items?: OrderItemSpec[];
  deliveryDate?: string | null;
  total?: string;
}

export interface OrderItemSpec {
  productId?: string;
  name?: string;
  quantity?: string;
  unit?: string;
}

export interface Delivery {
  id: string;
  deliveryNumber?: number | string;
  orderId?: string;
  orderNumber?: number | string;
  priority?: OrderPriority | string;
  customerName?: string | null;
  customerId?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  status?: string;
  address?: string | null;
}

export interface DailySummary {
  date: string;
  orders: number | { count: number; byStatus?: Record<string, number> };
  deliveries: number | { count: number; byStatus?: Record<string, number> };
  stockMovements: number | { count: number; byStatus?: Record<string, number> };
  warnings?: string[];
}
