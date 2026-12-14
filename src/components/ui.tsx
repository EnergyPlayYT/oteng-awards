"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function Spinner() {
  return <span className="spinner" aria-label="Lädt" />;
}

export function TwitchGlyph({ size = 22, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 28" aria-hidden>
      <path
        fill={color}
        d="M2 0 0 5v19h6v4h4l4-4h5l5-5V0H2Zm20 14-3.5 3.5H13l-3.5 3.5v-3.5H5V2h17v12Zm-5-8h-2v6h2V6Zm-6 0H9v6h2V6Z"
      />
    </svg>
  );
}

export function GoldTwitchLogo({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size * (28 / 24)} viewBox="0 0 24 28" aria-hidden>
      <defs>
        <linearGradient id="tw-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.35" stopColor="#f5d76e" />
          <stop offset="0.7" stopColor="#d4af37" />
          <stop offset="1" stopColor="#8a6d1f" />
        </linearGradient>
      </defs>
      <path
        fill="url(#tw-gold)"
        d="M2 0 0 5v19h6v4h4l4-4h5l5-5V0H2Zm20 14-3.5 3.5H13l-3.5 3.5v-3.5H5V2h17v12Zm-5-8h-2v6h2V6Zm-6 0H9v6h2V6Z"
      />
    </svg>
  );
}

export function Avatar({ src, alt, size = 96, className = "" }: { src: string; alt: string; size?: number; className?: string }) {
  return (
    <span className={`avatar-ring inline-block ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={size} height={size} style={{ width: size, height: size }} loading="lazy" referrerPolicy="no-referrer" />
    </span>
  );
}

export function Modal({
  open,
  onClose,
  children,
  width = 520,
  labelledBy,
}: {
  open: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  width?: number;
  labelledBy?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  // Portal an <body>: verhindert, dass Eltern mit backdrop-filter/transform das Overlay einsperren
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal panel p-6 sm:p-8" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmModal({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Zurück",
  danger,
  busy,
  onConfirm,
  onCancel,
  width,
}: {
  open: boolean;
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  width?: number;
}) {
  return (
    <Modal open={open} onClose={busy ? undefined : onCancel} labelledBy="confirm-title" width={width}>
      <h2 id="confirm-title" className="font-display gold-text text-2xl tracking-wider">
        {title}
      </h2>
      <div className="hairline my-5" />
      <div className="text-[0.98rem] leading-relaxed text-stone-300">{children}</div>
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        <button className={`btn ${danger ? "btn-danger" : "btn-gold"}`} onClick={onConfirm} disabled={busy}>
          {busy && <Spinner />} {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
      {children}
    </div>
  );
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Fehler ${res.status}`, res.status, data.code);
  return data as T;
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}
