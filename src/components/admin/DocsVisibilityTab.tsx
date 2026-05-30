import { useEffect, useState } from "react";
import { Save, Eye, EyeOff, Calendar } from "lucide-react";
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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("docs_config").select("*").limit(1).maybeSingle();
      setCfg(data as DocsConfig | null);
    })();
  }, []);

  if (!cfg) return <div className="text-muted-foreground">Loading…</div>;

  const update = (patch: Partial<DocsConfig>) => setCfg({ ...cfg, ...patch });

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("docs_config")
      .update({
        is_enabled: cfg.is_enabled,
        schedule_enabled: cfg.schedule_enabled,
        starts_at: cfg.starts_at,
        ends_at: cfg.ends_at,
        unavailable_message: cfg.unavailable_message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", cfg.id);
    setSaving(false);
    if (error) toast.error(error.message); else toast.success("Docs visibility updated");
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
        <p className="text-sm text-muted-foreground mt-1">Control public access to <code className="text-cyan">/docs</code>. Admins always bypass these gates.</p>
      </header>

      <div className="glass rounded-xl p-5">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="flex items-center gap-2">
            {cfg.is_enabled ? <Eye className="h-4 w-4 text-green-400" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
            <span>Publicly accessible</span>
          </span>
          <input type="checkbox" checked={cfg.is_enabled} onChange={(e) => update({ is_enabled: e.target.checked })} className="h-5 w-5 accent-cyan" />
        </label>
      </div>

      <div className="glass rounded-xl p-5 space-y-4">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="flex items-center gap-2"><Calendar className="h-4 w-4 text-cyan" /> Enforce schedule window</span>
          <input type="checkbox" checked={cfg.schedule_enabled} onChange={(e) => update({ schedule_enabled: e.target.checked })} className="h-5 w-5 accent-cyan" />
        </label>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Start</label>
            <input type="datetime-local" value={toLocalInput(cfg.starts_at)} onChange={(e) => update({ starts_at: fromLocalInput(e.target.value) })}
              disabled={!cfg.schedule_enabled}
              className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] disabled:opacity-50" />
          </div>
          <div>
            <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">End</label>
            <input type="datetime-local" value={toLocalInput(cfg.ends_at)} onChange={(e) => update({ ends_at: fromLocalInput(e.target.value) })}
              disabled={!cfg.schedule_enabled}
              className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] disabled:opacity-50" />
          </div>
        </div>
        <button onClick={resetWindow} className="text-xs text-cyan hover:underline">Reset to default (Jun 10–14, 2026 · Asia/Dhaka)</button>
      </div>

      <div className="glass rounded-xl p-5">
        <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Unavailable message</label>
        <textarea value={cfg.unavailable_message} onChange={(e) => update({ unavailable_message: e.target.value })}
          rows={3} className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)]" />
      </div>

      <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan text-black font-medium hover:bg-cyan/90 disabled:opacity-50">
        <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
