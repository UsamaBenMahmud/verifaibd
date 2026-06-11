import { Link, useRouterState } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Menu, X, AlertTriangle } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { Logo } from "@/components/brand/Logo";
import { useLang, useT, type StringKey } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { UserMenu } from "@/components/nav/UserMenu";
import { AdminSessionTimer } from "@/components/nav/AdminSessionTimer";

const desktopLinks: { to: string; key: StringKey }[] = [
  { to: "/detect", key: "nav.detect" },
  { to: "/detect-image-ai", key: "nav.imageAi" },
  { to: "/dashboard", key: "nav.dashboard" },
  { to: "/community", key: "nav.community" },
  { to: "/quiz", key: "nav.quiz" },
  { to: "/laws", key: "nav.laws" },
  { to: "/docs", key: "nav.docs" },
];

const drawerLinks: { to: string; key: StringKey; danger?: boolean; fallback?: string }[] = [
  { to: "/detect", key: "nav.detect" },
  { to: "/detect-image-ai", key: "nav.imageAi" },
  { to: "/dashboard", key: "nav.dashboard" },
  { to: "/community", key: "nav.community" },
  { to: "/quiz", key: "nav.quiz" },
  { to: "/laws", key: "nav.laws" },
  { to: "/docs", key: "nav.docs" },
  { to: "/submit-rumor", key: "nav.report", danger: true },
];

export function Navbar() {
  const { lang, toggle } = useLang();
  const tr = useT();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState<{ email: string; id: string } | null>(null);
  const [role, setRole] = useState<"admin" | "user">("user");

  useEffect(() => {
    let cancelled = false;
    const syncProfileRole = async (userId: string, fallbackRole: unknown) => {
      const initialRole = fallbackRole === "admin" ? "admin" : "user";
      setRole(initialRole);
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
      if (!cancelled) setRole(profile?.role === "admin" ? "admin" : initialRole);
    };
    const applySession = (session: Session | null) => {
      const u = session?.user;
      if (!u) { setAuthed(null); setRole("user"); return; }
      setAuthed({ email: u.email ?? "", id: u.id });
      window.setTimeout(() => { void syncProfileRole(u.id, u.user_metadata?.role); }, 0);
    };
    void supabase.auth.getSession().then(({ data }) => { if (!cancelled) applySession(data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => applySession(session));
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);

  useEffect(() => { setOpen(false); }, [path]);

  // Lock scroll when drawer open
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const onAdminExpire = async () => {
    sessionStorage.removeItem("adminSessionStart");
    await supabase.auth.signOut();
  };

  return (
    <header className="sticky top-0 z-50 glass-strong border-b border-[color:var(--border)]">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="shrink-0">
          <Logo />
        </Link>

        {/* DESKTOP nav */}
        <ul className="hidden lg:flex items-center gap-1">
          {desktopLinks.map((l) => {
            const active = path.startsWith(l.to);
            return (
              <li key={l.to}>
                <Link
                  to={l.to}
                  className={`px-3 py-2 text-sm font-medium rounded-md transition ${
                    active ? "text-cyan text-glow-cyan" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tr(l.key)}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* DESKTOP right cluster */}
        <div className="hidden lg:flex items-center gap-2">
          <button
            onClick={toggle}
            className="rounded-md border border-cyan/40 px-2.5 py-1.5 text-xs font-mono hover:bg-cyan/10 transition inline-flex items-center gap-1"
            title="Toggle language / ভাষা পরিবর্তন"
            aria-label="Toggle language"
          >
            <span className={lang === "en" ? "text-cyan font-bold" : "text-muted-foreground"}>EN</span>
            <span className="text-muted-foreground">|</span>
            <span className={lang === "bn" ? "text-cyan font-bold font-bangla" : "text-muted-foreground font-bangla"}>বাং</span>
          </button>
          <Link
            to="/submit-rumor"
            className="inline-flex items-center gap-1.5 rounded-md border border-danger/50 text-danger px-3 py-1.5 text-sm font-semibold hover:bg-danger/10 transition"
            title="Report suspicious content"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-danger animate-pulse-dot" />
            {tr("nav.report")}
          </Link>
          {authed ? (
            <>
              {role === "admin" && <AdminSessionTimer onExpire={onAdminExpire} />}
              <UserMenu initial={(authed.email[0] || "U").toUpperCase()} email={authed.email} role={role} />
            </>
          ) : (
            <Link
              to="/login"
              search={{ mode: "user", intent: "signup" }}
              className="rounded-md bg-cyan px-3 py-1.5 text-sm font-semibold text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong transition"
            >
              {tr("nav.tryFree")}
            </Link>
          )}
        </div>

        {/* MOBILE — hamburger only */}
        <div className="flex lg:hidden items-center">
          <button
            className="p-2 text-foreground"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </nav>

      {/* MOBILE DRAWER — slide from right */}
      <div
        className={`lg:hidden fixed inset-0 z-[70] transition-opacity duration-250 ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        aria-hidden={!open}
      >
        <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
        <aside
          className={`absolute top-0 right-0 h-full w-[85%] max-w-sm shadow-2xl flex flex-col transform transition-transform duration-[250ms] ease-out ${open ? "translate-x-0" : "translate-x-full"}`}
          style={{ background: "#0A192F" }}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-cyan/20">
            <Logo />
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-2 text-white/80 hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {drawerLinks.map((l) => {
                const danger = "danger" in l && l.danger;
                return (
                  <li key={l.to}>
                    <Link
                      to={l.to}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-2 px-4 rounded-md transition min-h-[48px] text-[18px] ${
                        danger ? "text-danger hover:bg-danger/10" : "text-white hover:bg-cyan/10"
                      }`}
                    >
                      {danger && <AlertTriangle className="h-4 w-4" />}
                      {tr(l.key)}
                    </Link>
                  </li>
                );
              })}
              {!authed && (
                <li>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="flex items-center px-4 rounded-md text-white hover:bg-cyan/10 min-h-[48px] text-[18px]"
                  >
                    {tr("nav.login")}
                  </Link>
                </li>
              )}
              {authed && (
                <li>
                  <button
                    onClick={async () => {
                      sessionStorage.removeItem("adminSessionStart");
                      await supabase.auth.signOut();
                      setOpen(false);
                    }}
                    className="w-full text-left px-4 rounded-md text-danger hover:bg-danger/10 min-h-[48px] text-[18px]"
                  >
                    {tr("nav.logout")}
                  </button>
                </li>
              )}
            </ul>
          </nav>
          <div className="p-4 border-t border-cyan/20">
            {!authed ? (
              <Link
                to="/login"
                search={{ mode: "user", intent: "signup" }}
                onClick={() => setOpen(false)}
                className="block text-center rounded-md bg-cyan text-[#0A192F] px-4 py-3 text-sm font-bold glow-cyan min-h-[48px] leading-[24px]"
              >
                {tr("nav.tryFree")}
              </Link>
            ) : (
              <div className="text-xs text-white/60 text-center font-mono">{authed.email}</div>
            )}
          </div>
        </aside>
      </div>
    </header>
  );
}
