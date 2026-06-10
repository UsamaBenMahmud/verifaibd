// Admin-only diagnostic page: verifies the HF_API_TOKEN backing
// /api/analyze-image and shows actionable fix-up steps when it's invalid.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { CheckCircle2, XCircle, RefreshCw, AlertTriangle, ExternalLink, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/hf-status")({
  head: () => ({
    meta: [
      { title: "HF Connection Status — VerifAI Admin" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: HfStatusPage,
});

type HealthResult = {
  ok: boolean;
  status: string;
  code: number;
  message: string;
  fix?: string;
  user?: string | null;
  tokenRole?: string | null;
  tokenName?: string | null;
  model?: string;
  modelReachable?: boolean;
  checkedAt?: string;
};

function HfStatusPage() {
  const [data, setData] = useState<HealthResult | null>(null);
  const [loading, setLoading] = useState(true);

  const run = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hf-healthcheck", { method: "GET" });
      const j = (await r.json()) as HealthResult;
      setData(j);
    } catch (e: any) {
      setData({
        ok: false,
        status: "network_error",
        code: 0,
        message: e?.message || "Request failed",
        fix: "Could not reach the server. Check your connection and try again.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void run(); }, [run]);

  const tone = !data ? "neutral" : data.ok ? "ok" : data.code === 401 ? "warn" : "err";
  const toneClass =
    tone === "ok"
      ? "border-safe/40 bg-safe/5"
      : tone === "warn"
        ? "border-warning/40 bg-warning/5"
        : tone === "err"
          ? "border-danger/40 bg-danger/5"
          : "border-[color:var(--border)]";

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <Link to="/admin" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-cyan mb-4">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin
      </Link>

      <h1 className="font-display text-3xl font-bold">HF Connection Status</h1>
      <p className="text-sm text-muted-foreground mt-1">
        Verifies the <code className="font-mono text-xs">HF_API_TOKEN</code> used by{" "}
        <code className="font-mono text-xs">/api/analyze-image</code>.
      </p>

      <div className={`mt-6 glass rounded-2xl p-6 border ${toneClass}`}>
        <div className="flex items-start gap-3">
          {loading ? (
            <RefreshCw className="h-6 w-6 text-cyan animate-spin shrink-0" />
          ) : data?.ok ? (
            <CheckCircle2 className="h-6 w-6 text-safe shrink-0" />
          ) : data?.code === 401 ? (
            <AlertTriangle className="h-6 w-6 text-warning shrink-0" />
          ) : (
            <XCircle className="h-6 w-6 text-danger shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="font-semibold">
              {loading ? "Checking…" : data?.ok ? "Connected" : `Problem: ${data?.status ?? "unknown"}`}
            </div>
            <div className="mt-1 text-sm text-muted-foreground">{data?.message ?? "Contacting Hugging Face…"}</div>

            {data?.ok && (
              <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-1.5 text-xs font-mono">
                <dt className="text-muted-foreground">User</dt><dd>{data.user ?? "—"}</dd>
                <dt className="text-muted-foreground">Token name</dt><dd>{data.tokenName ?? "—"}</dd>
                <dt className="text-muted-foreground">Token role</dt><dd>{data.tokenRole ?? "—"}</dd>
                <dt className="text-muted-foreground">Model</dt><dd className="truncate">{data.model ?? "—"}</dd>
                <dt className="text-muted-foreground">Model access</dt>
                <dd>{data.modelReachable ? "reachable ✓" : "not reachable ✗"}</dd>
                <dt className="text-muted-foreground">Checked</dt><dd>{data.checkedAt ?? "—"}</dd>
              </dl>
            )}

            {!loading && !data?.ok && data?.fix && (
              <div className="mt-4 rounded-md border border-[color:var(--border)] bg-[color:var(--bg-surface)] p-3 text-sm">
                <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">How to fix</div>
                {data.fix}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            onClick={run}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Re-test
          </button>
          <a
            href="https://huggingface.co/settings/tokens"
            target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan/40 px-3 py-2 text-sm text-cyan hover:bg-cyan/10"
          >
            Open HF tokens <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer">Raw response</summary>
        <pre className="mt-2 overflow-auto rounded-md border border-[color:var(--border)] bg-black/30 p-3 font-mono">
{JSON.stringify(data, null, 2)}
        </pre>
      </details>
    </div>
  );
}
