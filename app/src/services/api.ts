/** API client wired to the backend (Phase 6). Base URL from env. */

import axios from "axios";

const BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || "http://10.0.2.2:8000/v1";

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 120000,
  headers: { "Content-Type": "application/json" },
});

export const postText = (body: unknown) => api.post("/text", body);
export const postVoice = (formData: FormData) =>
  api.post("/voice", formData, { headers: { "Content-Type": "multipart/form-data" } });
export const getPending = () => api.get("/pending");
export const patchPending = (id: string, body: unknown) =>
  api.patch(`/pending/${id}`, body);
export const confirmPending = (id: string, idempotencyKey: string) =>
  api.post(`/pending/${id}/confirm`, null, {
    headers: { "Idempotency-Key": idempotencyKey },
  });
export const getInventory = () => api.get("/inventory");
export const getOrders = () => api.get("/orders");
export const getDeliveries = (from?: string, to?: string) =>
  api.get("/deliveries", { params: { from, to } });
export const getDailySummary = () => api.get("/summary/daily");
export const getCommits = () => api.get("/commits");
export const undoCommit = (id: string) => api.post(`/commits/${id}/undo`);

export default api;
