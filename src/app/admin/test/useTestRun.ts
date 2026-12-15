"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TestRun } from "@/lib/testrun";

const KEY = "oa-testlauf";

function read(): TestRun | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as TestRun | null;
    return r?.v === 1 ? r : null;
  } catch {
    return null;
  }
}

/** Testlauf im lokalen Speicher: überlebt Neuladen und hält Steuerung und Testbühne synchron. */
export function useTestRun() {
  const [run, setRun] = useState<TestRun | null>(null);
  const [ready, setReady] = useState(false);
  const ref = useRef<TestRun | null>(null);

  useEffect(() => {
    const load = () => {
      ref.current = read();
      setRun(ref.current);
      setReady(true);
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const save = useCallback((next: TestRun) => {
    const saved = { ...next, version: (ref.current?.version ?? 0) + 1 };
    localStorage.setItem(KEY, JSON.stringify(saved));
    ref.current = saved;
    setRun(saved);
  }, []);

  const update = useCallback(
    (change: (r: TestRun) => TestRun) => {
      if (ref.current) save(change(ref.current));
    },
    [save],
  );

  return { run, ready, update, save };
}
