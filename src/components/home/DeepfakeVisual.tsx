// Client-only wrapper for the 3D deepfake visual — the Canvas must never
// render on the server (SSR), so we gate on mount.
import { useEffect, useState } from "react";
import { DeepfakeScene } from "./DeepfakeScene";
import { useLang, t } from "@/lib/i18n";

export function DeepfakeVisual() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div className="relative h-[340px] sm:h-[420px]">
        {mounted ? (
          <DeepfakeScene />
        ) : (
          <div className="absolute inset-0 skeleton" aria-hidden />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-4 py-3 text-xs font-mono">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-primary" />
            {L("Authentic", "আসল")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-fake" />
            {L("Synthetic", "কৃত্রিম")}
          </span>
        </div>
      </div>
      <div className="border-t border-[color:var(--border)] px-4 py-3">
        <p className="text-sm text-muted-foreground">
          {L(
            "Anatomy of a deepfake — one face, two realities. Our model learns to tell them apart.",
            "একটি ডিপফেকের শারীরবৃত্তি — এক মুখ, দুই বাস্তবতা। আমাদের মডেল এদের পার্থক্য করতে শেখে।",
          )}
        </p>
      </div>
    </div>
  );
}
