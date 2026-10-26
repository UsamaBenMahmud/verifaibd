// Client-only wrapper for the 3D deepfake visual — the Canvas must never
// render on the server (SSR), so we gate on mount.
import { lazy, Suspense, useEffect, useState } from "react";

// Loaded after the page shows so three.js does not block first paint.
const ScannerScene = lazy(() => import("./ScannerScene").then((m) => ({ default: m.ScannerScene })));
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
          <Suspense fallback={<div className="absolute inset-0 skeleton" aria-hidden />}><ScannerScene /></Suspense>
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
            "How detection works — the model scans every face, frame by frame, and flags the ones that look synthetic.",
            "শনাক্তকরণ যেভাবে কাজ করে — মডেল প্রতিটি ফ্রেমে মুখ স্ক্যান করে এবং কৃত্রিম মনে হলে চিহ্নিত করে।",
          )}
        </p>
      </div>
    </div>
  );
}
