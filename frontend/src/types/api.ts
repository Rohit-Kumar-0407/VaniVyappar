/** Types mirror docs/API.md. Quantities and amounts are decimal strings, never numbers. */

export type FieldState = 'filled' | 'needs_check' | 'blank';
export type Mode = 'large' | 'short';
export type LanguageHint = 'hi_en' | 'hi' | 'en';
export type PendingStatus = 'pending' | 'confirmed' | 'rejected' | 'expired';

export interface FieldCandidate {
  value: unknown;
  label?: string;
  reason?: string;
}

export interface ParsedField {
  value: unknown;
  state: FieldState;
  confidence?: number | null;
  candidates?: FieldCandidate[];
  raw_span?: string | null;
}

export interface ParsedIntent {
  type: string;
  issues?: string[];
  fields: Record<string, ParsedField>;
}

export interface ParseResult {
  language: string;
  intents: ParsedIntent[];
}

export type ActionType =
  | 'add_stock'
  | 'create_order'
  | 'cancel_order'
  | 'create_delivery'
  | 'mark_delivery_done'
  | 'mark_delivery_missed'
  | 'check_stock'
  | 'list_orders'
  | 'list_deliveries';

export interface OrderItemSpec {
  productId: string;
  quantityBase: string;
  unit: string;
}

export interface ActionSpec {
  type: ActionType;
  productId?: string;
  quantityBase?: string;
  unit?: string;
  customerId?: string;
  items?: OrderItemSpec[];
  deliveryDate?: string | null;
  deliveryTime?: string | null;
  orderId?: string;
  deliveryId?: string;
  reference?: string;
  [key: string]: unknown;
}

export interface ActionPayload {
  actions: ActionSpec[];
  language: string | null;
  notes: string | null;
  [key: string]: unknown;
}

export interface PendingOut {
  id: string;
  businessId: string;
  status: PendingStatus | string;
  mode: Mode | string;
  summary: string | null;
  payload: ActionPayload;
  version: number;
  transcriptId: string | null;
  autoConfirmEligible: boolean;
  createdAt: string;
  expiresAt: string | null;
}

export interface CommitOut {
  id: string;
  businessId: string;
  pendingId?: string | null;
  status?: string;
  summary?: string | null;
  payload?: ActionPayload | null;
  actor?: string | null;
  idempotencyKey?: string | null;
  createdAt?: string;
  undoneAt?: string | null;
  [key: string]: unknown;
}

export interface PipelineResponse {
  transcriptId: string;
  transcript: string;
  language: string;
  parse: ParseResult | null;
  pending: PendingOut | null;
  results: unknown;
  warnings: string[];
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  businessId: string;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface InventoryItem {
  productId: string;
  name: string;
  variant?: string | null;
  onHand: string;
  reserved: string;
  available: string;
  low: boolean;
}

export interface Order {
  id: string;
  status?: string;
  customerId?: string;
  customerName?: string | null;
  items?: OrderItemSpec[];
  deliveryDate?: string | null;
  createdAt?: string;
  [key: string]: unknown;
}

export interface Delivery {
  id: string;
  orderId?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  status?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  createdAt?: string;
  [key: string]: unknown;
}

export interface DailySummary {
  date: string;
  orders: number | string;
  deliveries: number | string;
  stockMovements: number | string;
  warnings: string[];
}

export interface ImportError {
  row?: number;
  message: string;
}

export interface ImportResult {
  created: number;
  updated: number;
  errors: Array<string | ImportError>;
}

export interface TextRequest {
  text: string;
  mode: Mode;
  languageHint: LanguageHint;
  autoConfirmEligible: boolean;
}

export interface VoiceRequest {
  audio: Blob;
  filename: string;
  mode: Mode;
  languageHint: LanguageHint;
  autoConfirmEligible: boolean;
}

export interface PendingPatch {
  expectedVersion: number;
  payload: ActionPayload;
  summary?: string;
}
