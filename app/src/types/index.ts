/** TypeScript types for API responses and UI state (Phase 6). */

export type Language = "hi" | "en" | "hinglish";
export type Mode = "short" | "large";

export interface Field {
  value: unknown;
  state: "filled" | "needs_check" | "blank";
  confidence: number;
  source: "spoken" | "carried_over" | "inferred_from_data";
  candidates: Array<{ id: string; label: string; score: number }>;
  raw_span: string | null;
}

export interface Intent {
  type:
    | "add_stock"
    | "create_order"
    | "edit_order"
    | "check_stock"
    | "list_orders"
    | "list_deliveries"
    | "undo_last";
  fields: Record<string, Field>;
  issues: string[];
}

export interface ParseResult {
  transcript_id: string | null;
  language: string;
  intents: Intent[];
}

export interface PendingAction {
  id: string;
  payload: unknown;
  summary: string;
  mode: Mode;
  status: "pending" | "confirmed" | "rejected" | "expired";
  auto_confirm_eligible: boolean;
  transcript_id: string | null;
  version: number;
  expires_at: string | null;
}

export interface Commit {
  id: string;
  pending_action_id: string;
  idempotency_key: string;
  status: "applied" | "undone";
  applied_at: string | null;
  undone_at: string | null;
  summary: unknown;
}

export interface Product {
  id: string;
  name: string;
  variant: string | null;
  brand: string | null;
  sku: string;
  on_hand: number;
  reserved: number;
  available: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
}

export interface Order {
  id: string;
  customer_name: string;
  status: string;
  item_count: number;
  reserved: number;
  backordered: number;
}

export interface Delivery {
  id: string;
  customer_name: string;
  order_ref: string;
  scheduled_for: string;
  status: "scheduled" | "done" | "missed" | "cancelled";
}

export interface ApiError {
  message: string;
  status?: number;
}
