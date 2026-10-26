import { ExternalLink } from "lucide-react";
import { HF_SPACE_URL, KAGGLE_URL } from "@/lib/links";
import { useT } from "@/lib/i18n";

type Props = { variant?: "solid" | "outline"; className?: string };
const base = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold min-h-[40px] transition";
const look = (v: Props["variant"]) =>
  v === "solid" ? "bg-primary text-primary-foreground hover:opacity-90" : "border border-border text-foreground hover:bg-accent";

export function KaggleButton({ variant = "outline", className = "" }: Props) {
  const tr = useT();
  return (
    <a href={KAGGLE_URL} target="_blank" rel="noopener noreferrer" className={`${base} ${look(variant)} ${className}`}>
      {tr("cta.kaggle")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}

export function HfButton({ variant = "outline", className = "" }: Props) {
  const tr = useT();
  return (
    <a href={HF_SPACE_URL} target="_blank" rel="noopener noreferrer" className={`${base} ${look(variant)} ${className}`}>
      {tr("cta.hf")} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}
