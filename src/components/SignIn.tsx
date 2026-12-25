import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLang, t } from "@/lib/i18n";

const GOOGLE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>';

export function GoogleButton({ label, redirect }: { label: string; redirect: string }) {
  const { lang } = useLang();
  const go = async () => {
    try { sessionStorage.setItem("verifai_after_login", redirect); } catch { /* ignore */ }
    const safePath = redirect.startsWith("/") ? redirect : "/dashboard";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}${safePath}`,
      },
    });
    if (error) toast.error(t("Google sign-in failed", "Google সাইন-ইন ব্যর্থ", lang));
  };
  return (
    <button type="button" onClick={go} className="google-btn w-full inline-flex items-center justify-center rounded-xl text-sm" style={{ padding: "10px 12px", gap: 10, fontFamily: "'Google Sans', var(--font-sans)", fontWeight: 500, lineHeight: "20px" }}>
      <span aria-hidden="true" style={{ width: 18, height: 18, display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: GOOGLE_SVG.replace("<svg ", '<svg width="18" height="18" ') }} />
      {label}
    </button>
  );
}

export function SignIn({ redirect = "/dashboard", initial = "in", compact = false }: { redirect?: string; initial?: "in" | "up"; compact?: boolean }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [mode, setMode] = useState<"in" | "up">(initial);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) toast.error(error.message);
    } else {
      const { error } = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: `${window.location.origin}${redirect}` } });
      if (error) toast.error(error.message); else setSent(true);
    }
    setBusy(false);
  };
  const input = "w-full rounded-xl bg-muted border border-[color:var(--border)] px-3 py-2 text-sm mt-1";
  if (sent) return <div className={compact ? "" : "surface rounded-2xl p-6 max-w-md"} role="status"><p className="font-semibold">{L("Check your email", "ইমেইল দেখুন")}</p><p className="mt-1 text-sm text-muted-foreground">{L("Click the link we sent to confirm your account. Your 10 free credits are added after you confirm.", "অ্যাকাউন্ট নিশ্চিত করতে পাঠানো লিংকে ক্লিক করুন। নিশ্চিত করার পর ১০টি ফ্রি ক্রেডিট যোগ হবে।")}</p></div>;
  return (
    <div className={compact ? "" : "surface rounded-2xl p-6 max-w-md"}>
      <GoogleButton redirect={redirect} label={mode === "up" ? L("Sign up with Google", "Google দিয়ে সাইন আপ") : L("Continue with Google", "Google দিয়ে চালিয়ে যান")} />
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">{L("Email", "ইমেইল")}<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
        <label className="block text-sm">{L("Password", "পাসওয়ার্ড")}<input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={input} /></label>
        <button disabled={busy} className="w-full rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50">{mode === "in" ? L("Sign in", "সাইন ইন") : L("Create account", "অ্যাকাউন্ট তৈরি")}</button>
      </form>
      <div className="mt-3 flex justify-between gap-2 text-xs">
        <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="text-highlight hover:underline">{mode === "in" ? L("No account? Create one", "অ্যাকাউন্ট নেই? তৈরি করুন") : L("Have an account? Sign in", "অ্যাকাউন্ট আছে? সাইন ইন")}</button>
        {mode === "in" && <Link to="/forgot-password" className="text-highlight hover:underline">{L("Forgot password?", "পাসওয়ার্ড ভুলে গেছেন?")}</Link>}
      </div>
    </div>
  );
}
