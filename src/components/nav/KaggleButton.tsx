import { ExternalLink } from "lucide-react";
import { KAGGLE_URL } from "@/lib/links";
import { useT } from "@/lib/i18n";

export function KaggleButton({ variant = "solid", className = "" }: { variant?: "solid" | "outline"; className?: string }) {
  const tr = useT();
  const base = "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold min-h-[40px] transition";
  const look = variant === "solid"
    ? "bg-cyan text-[color:var(--bg-deep)] hover:opacity-90"
    : "border border-cyan/50 text-cyan hover:bg-cyan/10";
  return (
    <a href={KAGGLE_URL} target="_blank" rel="noopener noreferrer" className={`${base} ${look} ${className}`}>
      {tr("cta.kaggle")} <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}
