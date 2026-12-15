import { useSyncExternalStore } from "react";
import { content } from "../lib/content";
import { EMPTY, revive, type Progress } from "./model";

const KEY = "crusaders.academy.progress";
const known = new Set(content.order);

function read(): Progress {
  try {
    return revive(localStorage.getItem(KEY), known);
  } catch {
    return EMPTY; // storage blocked (a private window): progress lives for this visit only
  }
}

let state: Progress = read();
const listeners = new Set<() => void>();

export function updateProgress(change: (p: Progress) => Progress) {
  const next = change(state);
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* kept in memory for this visit */
  }
  listeners.forEach((l) => l());
}

export function resetProgress() {
  updateProgress(() => EMPTY);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = read();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
