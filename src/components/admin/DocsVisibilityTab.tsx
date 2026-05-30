import { useEffect, useState } from "react";
import { Save, Eye, EyeOff, Calendar, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { DocsConfig } from "@/lib/docsConfig";

// Convert ISO -> value for <input type="datetime-local"> in the user's local TZ
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(s: string): string {
  return new Date(s).toISOString();
}

export function DocsVisibilityTab() {
  const [cfg, setCfg] = useState<DocsConfig | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("docs_config")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) toast.error(error.message);
      setCfg(data as DocsConfig | null);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setIsAdmin(false);
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin,role")
        .eq("id", user.id)
        .maybeSingle();
      setIsAdmin(!!(profile?.is_admin || profile?.role === "admin"));
    })();
  }, []);

  if (!cfg) return <div className="text-muted-foreground">Loading…</div>;

  const update = (patch: Partial<DocsConfig>) => setCfg({ ...cfg, ...patch });

  const persist = async (next: DocsConfig, successMessage?: string) => {
    if (!isAdmin) {
      toast.error("Sign in as an admin to change docs visibility");
      return null;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from("docs_config")
      .update({
        is_enabled: next.is_enabled,
        schedule_enabled: next.schedule_enabled,
        starts_at: next.starts_at,
        ends_at: next.ends_at,
        unavailable_message: next.unavailable_message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", next.id)
      .select("*")
      .single();
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return null;
    }
    setCfg(data as DocsConfig);
    toast.success(successMessage ?? "Docs visibility updated");
    return data as DocsConfig;
  };

  const save = async () => {
    await persist(cfg);
  };

  const togglePublicAccess = async () => {
    const previous = cfg;
    const next = { ...cfg, is_enabled: !cfg.is_enabled };
    setCfg(next);
    const saved = await persist(
      next,
      next.is_enabled ? "Docs are ON for public visitors" : "Docs are OFF for public visitors",
    );
    if (!saved) setCfg(previous);
  };

  const resetWindow = () => {
    update({
      starts_at: "2026-06-09T18:00:00.000Z",
      ends_at: "2026-06-14T17:59:00.000Z",
      schedule_enabled: true,
    });
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="font-display text-2xl font-bold">Docs Visibility</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Control public access to <code className="text-cyan">/docs</code>. Admins always bypass
          these gates.
        </p>
      </header>

      {isAdmin === false && (
        <div className="glass rounded-xl p-4 border border-danger/40 text-sm text-danger">
          Sign in as an admin to change this switch. Public visitors will still follow the saved
          ON/OFF setting.
        </div>
      )}

      <div
        className={`glass rounded-xl p-5 border ${cfg.is_enabled ? "border-safe/40" : "border-danger/40"}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <span className="flex items-center gap-3">
            <span
              className={`h-10 w-10 rounded-full flex items-center justify-center ${cfg.is_enabled ? "bg-safe/15 text-safe" : "bg-danger/15 text-danger"}`}
            >
              {cfg.is_enabled ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </span>
            <span>
              <span className="block font-semibold">
                Public docs are {cfg.is_enabled ? "ON" : "OFF"}
              </span>
              <span className="text-sm text-muted-foreground">
                {cfg.is_enabled
                  ? "Visitors can access /docs when the schedule also allows it."
                  : "Visitors see the unavailable screen. Admins can still preview."}
              </span>
            </span>
          </span>
          <button
            type="button"
            onClick={togglePublicAccess}
            disabled={saving || !isAdmin}
            aria-pressed={cfg.is_enabled}
            className={`relative h-8 w-16 shrink-0 rounded-full border transition disabled:opacity-60 ${cfg.is_enabled ? "bg-safe/25 border-safe/50" : "bg-danger/20 border-danger/50"}`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full transition-transform ${cfg.is_enabled ? "translate-x-8 bg-safe" : "translate-x-1 bg-danger"}`}
            />
            <span className="sr-only">Toggle public documentation visibility</span>
          </button>
        </div>
      </div>

      <div className="glass rounded-xl p-5 space-y-4">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-cyan" /> Enforce schedule window
          </span>
          <input
            type="checkbox"
            checked={cfg.schedule_enabled}
            onChange={(e) => update({ schedule_enabled: e.target.checked })}
            disabled={!isAdmin}
            className="h-5 w-5 accent-cyan"
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">
              Start
            </label>
            <input
              type="datetime-local"
              value={toLocalInput(cfg.starts_at)}
              onChange={(e) => update({ starts_at: fromLocalInput(e.target.value) })}
              disabled={!cfg.schedule_enabled}
              readOnly={!isAdmin}
              className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">
              End
            </label>
            <input
              type="datetime-local"
              value={toLocalInput(cfg.ends_at)}
              onChange={(e) => update({ ends_at: fromLocalInput(e.target.value) })}
              disabled={!cfg.schedule_enabled}
              readOnly={!isAdmin}
              className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] disabled:opacity-50"
            />
          </div>
        </div>
        <button onClick={resetWindow} className="text-xs text-cyan hover:underline">
          Reset to default (Jun 10–14, 2026 · Asia/Dhaka)
        </button>
      </div>

      <div className="glass rounded-xl p-5">
        <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">
          Unavailable message
        </label>
        <textarea
          value={cfg.unavailable_message}
          onChange={(e) => update({ unavailable_message: e.target.value })}
          readOnly={!isAdmin}
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)]"
        />
      </div>

      <button
        onClick={save}
        disabled={saving || !isAdmin}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan text-[color:var(--bg-deep)] font-medium hover:bg-cyan/90 disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{" "}
        {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
