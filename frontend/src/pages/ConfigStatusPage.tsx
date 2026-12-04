import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { fetchConfigStatus } from "../api/client";
import type { SystemConfigStatusResponse } from "../types/api";

export function ConfigStatusPage() {
  const [status, setStatus] = useState<SystemConfigStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadStatus = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchConfigStatus(signal);
      setStatus(data);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not load configuration status."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus]);

  return (
    <section className="py-10 sm:py-14 px-4 sm:px-6 lg:px-8 bg-slate-50/70 min-h-[calc(100vh-4.5rem)]">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Backend Configuration Status</span>
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Gemini AI &amp; System Readiness
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-slate-600">
              Verifies which backend Gemini API key slots are configured in{" "}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-xs">
                backend/.env
              </code>{" "}
              without revealing any secret values.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {isLoading && !status ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
          </div>
        ) : status ? (
          <div className="space-y-6">
            {/* Summary Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <KeyRound className="h-4 w-4 text-indigo-600" />
                  <span>Configured Gemini Keys</span>
                </div>
                <div className="font-display text-2xl font-extrabold text-slate-900">
                  {status.configured_keys_count} / {status.total_key_slots}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Sparkles className="h-4 w-4 text-violet-600" />
                  <span>Active Gemini Model</span>
                </div>
                <div className="font-display text-lg font-bold text-slate-900">
                  {status.gemini_model}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Database className="h-4 w-4 text-blue-600" />
                  <span>PostgreSQL Config</span>
                </div>
                <div
                  className={`font-display text-lg font-bold ${
                    status.database_configured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {status.database_configured ? "Configured" : "Not Configured"}
                </div>
              </div>
            </div>

            {/* 3 Gemini Key Slots */}
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-md shadow-slate-900/5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Gemini API Key Slots
                  </h2>
                  <p className="text-xs text-slate-500">
                    Keys remain strictly on the backend; only boolean presence
                    is reported.
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    status.gemini_configured
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {status.gemini_configured
                    ? "AI Ready"
                    : "No Keys Configured"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {status.gemini_keys.map((keySlot) => (
                  <motion.div
                    key={keySlot.slot}
                    whileHover={{ y: -2 }}
                    className={`rounded-2xl border p-5 space-y-3 ${
                      keySlot.configured
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-slate-200 bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-xs font-bold text-slate-800">
                        {keySlot.slot}
                      </code>
                      {keySlot.configured ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 text-slate-400" />
                      )}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        keySlot.configured
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }`}
                    >
                      {keySlot.configured
                        ? "Configured (Hidden)"
                        : "Not Configured"}
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs sm:text-sm text-indigo-950 space-y-1">
                <div className="font-semibold">
                  Retry &amp; Controlled Fallback Policy (
                  {status.retry_attempts_per_key} retries/key with exponential
                  backoff)
                </div>
                <p className="text-indigo-800">{status.fallback_policy}</p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
