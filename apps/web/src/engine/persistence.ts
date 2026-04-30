// localStorage-backed state. Keeps the journey resumable across refreshes without a backend.

import type { ConversationTurn, MemoryEntry } from "../types";

const NS = "vessel.v1";

export type Phase =
  | "entry"
  | "establishment"
  | "assembling"
  | "exchange"
  | "closed"
  | "continuum";

interface PersistedState {
  phase: Phase;
  companyId: string;
  startedAt: string | null;
  closedAt: string | null;
  videoOptIn: "undecided" | "maybe" | "interested" | "declined";
  roomLog: ConversationTurn[];
  continuumLog: ConversationTurn[];
  memory: MemoryEntry[];
}

const DEFAULT: PersistedState = {
  phase: "entry",
  companyId: "shell",
  startedAt: null,
  closedAt: null,
  videoOptIn: "undecided",
  roomLog: [],
  continuumLog: [],
  memory: [],
};

export function loadState(): PersistedState {
  if (typeof window === "undefined") return { ...DEFAULT };
  try {
    const raw = window.localStorage.getItem(NS);
    if (!raw) return { ...DEFAULT };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return { ...DEFAULT, ...parsed };
  } catch {
    return { ...DEFAULT };
  }
}

export function saveState(state: PersistedState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(NS, JSON.stringify(state));
}

export function resetState(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(NS);
}

export type { PersistedState };
