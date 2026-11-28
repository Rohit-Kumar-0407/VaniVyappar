/** Zustand store: draft state + cache invalidation (Phase 6). */

import { create } from "zustand";

interface DraftState {
  mode: "short" | "large";
  countdownSeconds: number;
  draft: unknown;
  setMode: (m: "short" | "large") => void;
  setDraft: (d: unknown) => void;
  clearDraft: () => void;
}

export const useDraftStore = create<DraftState>((set) => ({
  mode: "short",
  countdownSeconds: 3,
  draft: null,
  setMode: (m) => set({ mode: m }),
  setDraft: (d) => set({ draft: d }),
  clearDraft: () => set({ draft: null }),
}));
