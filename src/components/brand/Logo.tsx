export function Logo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const text = size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-lg";
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground font-display text-sm font-bold" aria-hidden>V</span>
      <span className={`${text} font-display font-bold tracking-tight text-foreground`}>
        Verif<span className="text-highlight">AI</span>
      </span>
    </div>
  );
}
