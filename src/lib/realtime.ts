import "server-only";
import type { PublicState } from "./types";

/**
 * Echtzeit-Verteiler (Server-Sent Events).
 *
 * Pro Serverprozess gibt es genau EINEN Poller, der einmal pro Sekunde eine winzige
 * Versionsabfrage an die Datenbank stellt. Ändert sich die Version, wird der
 * öffentliche Zustand einmal berechnet und an alle verbundenen Clients gepusht.
 * Dadurch skaliert die Last nicht mit der Zahl der Zuschauer, und mehrere
 * Server-Instanzen bleiben über die Datenbank synchron.
 */

type Listener = (state: PublicState) => void;

type Hub = {
  listeners: Set<Listener>;
  lastKey: string | null;
  last: PublicState | null;
  timer: ReturnType<typeof setInterval> | null;
  busy: boolean;
};

const g = globalThis as unknown as { __oaHub?: Hub };
const hub: Hub = (g.__oaHub ??= { listeners: new Set(), lastKey: null, last: null, timer: null, busy: false });

async function tick(force = false) {
  if (hub.busy) return;
  hub.busy = true;
  try {
    const { getVersion, getPublicState } = await import("./event");
    const key = await getVersion();
    if (force || key !== hub.lastKey || !hub.last) {
      const state = await getPublicState();
      hub.lastKey = `${state.eventId}:${state.version}`;
      hub.last = state;
      for (const l of hub.listeners) {
        try {
          l(state);
        } catch {}
      }
    }
  } catch (e) {
    console.error("[realtime]", e);
  } finally {
    hub.busy = false;
  }
}

function ensureTimer() {
  if (hub.timer) return;
  hub.timer = setInterval(() => void tick(), 1000);
}

export function subscribe(listener: Listener): () => void {
  hub.listeners.add(listener);
  ensureTimer();
  if (hub.last) listener(hub.last);
  else void tick();
  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size === 0 && hub.timer) {
      clearInterval(hub.timer);
      hub.timer = null;
    }
  };
}

/** Sofortige Verteilung nach einer Änderung in diesem Prozess. */
export function notifyChange() {
  setTimeout(() => void tick(true), 0);
}
