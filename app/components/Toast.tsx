"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export type ToastVariant = "success" | "error";

export interface ToastMessage {
  id: number;
  variant: ToastVariant;
  title: string;
  description?: string;
}

export function Toast({
  toast,
  onDismiss,
  dark = true,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
  dark?: boolean;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, toast.variant === "error" ? 6000 : 4000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isSuccess = toast.variant === "success";
  const accent = isSuccess ? "#10b981" : "#ef4444";

  return (
    <div
      role={isSuccess ? "status" : "alert"}
      aria-live={isSuccess ? "polite" : "assertive"}
      className="fixed bottom-5 right-5 z-[100] flex w-[calc(100vw-2.5rem)] max-w-sm items-start gap-3 rounded-xl px-4 py-3.5 shadow-2xl transition-all duration-200"
      style={{
        background: dark ? "rgba(13,27,46,0.96)" : "rgba(255,255,255,0.98)",
        border: `1px solid ${isSuccess ? "rgba(16,185,129,0.35)" : "rgba(239,68,68,0.35)"}`,
        backdropFilter: "blur(16px)",
        color: dark ? "#e2e8f0" : "#0f172a",
      }}
    >
      {isSuccess ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" style={{ color: accent }} aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: accent }} aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug">{toast.title}</p>
        {toast.description && (
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: dark ? "#94a3b8" : "#475569" }}>
            {toast.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded-md p-1 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-400"
        style={{ color: dark ? "#64748b" : "#94a3b8" }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
