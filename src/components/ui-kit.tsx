// Small shared building blocks: page shell, section, reveal-on-scroll, theme toggle, planned tag.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";

export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${inView ? "in" : ""} ${className}`}>{children}</div>;
}

export function PageHeader({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: string }) {
  return (
    <header className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-8">
      {eyebrow && <p className="text-xs font-mono uppercase tracking-widest text-highlight">{eyebrow}</p>}
      <h1 className="mt-2 font-display text-4xl sm:text-5xl font-bold max-w-3xl">{title}</h1>
      {intro && <p className="mt-4 text-lg text-muted-foreground max-w-2xl">{intro}</p>}
    </header>
  );
}

export function Section({ id, title, children }: { id?: string; title?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
      {title && <h2 className="font-display text-2xl sm:text-3xl font-bold max-w-3xl">{title}</h2>}
      <div className={title ? "mt-8" : ""}>{children}</div>
    </section>
  );
}

export function Planned({ label = "Planned" }: { label?: string }) {
  return <span className="inline-flex rounded-full border border-warning/50 px-2 py-0.5 text-[11px] font-mono uppercase tracking-wider text-warning">{label}</span>;
}

export function ThemeToggle() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem("verifai-theme");
    const isLight = saved === "light";
    setLight(isLight);
    document.documentElement.classList.toggle("light", isLight);
    document.documentElement.classList.toggle("dark", !isLight);
  }, []);
  const flip = () => {
    const next = !light;
    setLight(next);
    localStorage.setItem("verifai-theme", next ? "light" : "dark");
    document.documentElement.classList.toggle("light", next);
    document.documentElement.classList.toggle("dark", !next);
  };
  return (
    <button onClick={flip} aria-label={light ? "Switch to dark theme" : "Switch to light theme"} className="rounded-xl border border-[color:var(--border)] p-2">
      {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  );
}

/** Subtle hover tilt + edge glow for cards (.surface / .tilt). Off on touch and reduced motion. */
export function TiltEffects() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let current: HTMLElement | null = null;
    const reset = (el: HTMLElement) => { el.style.removeProperty("--rx"); el.style.removeProperty("--ry"); el.classList.remove("tilting"); };
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(".surface, .tilt") as HTMLElement | null;
      if (current && current !== el) reset(current);
      current = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width > 900 || r.height > 700) return; // skip big panels
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add("tilting");
      el.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * 5).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${((x + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${((y + 0.5) * 100).toFixed(1)}%`);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => document.removeEventListener("pointermove", move);
  }, []);
  return null;
}
