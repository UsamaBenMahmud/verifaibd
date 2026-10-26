// Live model status: pings /api/hf-status (which pings the Hugging Face Space).
import { useQuery } from "@tanstack/react-query";
import { useLang, t } from "@/lib/i18n";

type Status = "online" | "waking" | "offline";

export function StatusChip() {
  const { lang } = useLang();
  const { data, isLoading } = useQuery({
    queryKey: ["hf-status"],
    queryFn: async (): Promise<Status> => {
      const r = await fetch("/api/hf-status", { signal: AbortSignal.timeout(12_000) });
      if (!r.ok) return "offline";
      const j = await r.json();
      return j.status as Status;
    },
    retry: false,
    refetchInterval: 60_000,
    staleTime: 55_000,
  });
  const s: Status | "checking" = isLoading ? "checking" : data ?? "offline";
  const map = {
    checking: { dot: "bg-muted-foreground", en: "Checking", bn: "যাচাই হচ্ছে" },
    online: { dot: "bg-real", en: "Model online", bn: "মডেল অনলাইন" },
    waking: { dot: "bg-uncertain", en: "Waking up", bn: "চালু হচ্ছে" },
    offline: { dot: "bg-fake", en: "Offline", bn: "অফলাইন" },
  }[s];
  return (
    <span role="status" aria-live="polite" className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${map.dot} ${s === "online" ? "animate-pulse-dot" : ""}`} aria-hidden />
      {t(map.en, map.bn, lang)}
    </span>
  );
}
