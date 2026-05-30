import { Lock, Clock } from "lucide-react";
import type { DocsConfig } from "@/lib/docsConfig";

export function DocsUnavailable({ cfg }: { cfg: DocsConfig | null }) {
  const now = new Date();
  const start = cfg ? new Date(cfg.starts_at) : null;
  const end = cfg ? new Date(cfg.ends_at) : null;
  const upcoming = start && start.getTime() > now.getTime();

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="glass rounded-2xl p-8 sm:p-12 max-w-xl text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-cyan/10 border border-cyan/30 flex items-center justify-center mb-6">
          <Lock className="h-7 w-7 text-cyan" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Documentation Unavailable</h1>
        <p className="mt-3 text-muted-foreground">
          {cfg?.unavailable_message ?? "This page is currently not published."}
        </p>
        {cfg?.schedule_enabled && start && end && (
          <div className="mt-6 inline-flex items-center gap-2 text-sm text-cyan border border-cyan/30 rounded-full px-4 py-2 bg-cyan/5">
            <Clock className="h-4 w-4" />
            {upcoming ? "Opens" : "Window"}: {start.toLocaleString()} → {end.toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}
