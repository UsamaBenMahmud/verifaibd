import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useLang, t } from "@/lib/i18n";

export function SignIn({ redirect = "/developers" }: { redirect?: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) toast.error(error.message);
    } else {
      const { error } = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: `${window.location.origin}${redirect}` } });
      if (error) toast.error(error.message); else toast.success(L("Check your email to confirm your account.", "অ্যাকাউন্ট নিশ্চিত করতে ইমেইল দেখুন।"));
    }
    setBusy(false);
  };
  const google = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}${redirect}` });
    if (r.error) toast.error(L("Google sign-in failed", "Google সাইন-ইন ব্যর্থ"));
  };
  const input = "w-full rounded-xl bg-muted border border-[color:var(--border)] px-3 py-2 text-sm mt-1";
  return (
    <div className="surface rounded-2xl p-6 max-w-md">
      <p className="text-sm text-muted-foreground">{L("Sign in for credits, API keys and usage. The public Analyze page needs no account.", "ক্রেডিট, API কী ও ব্যবহার দেখতে সাইন ইন করুন। পাবলিক বিশ্লেষণ পাতায় অ্যাকাউন্ট লাগে না।")}</p>
      <button onClick={google} className="mt-4 w-full rounded-xl border border-[color:var(--border)] px-4 py-2 text-sm font-semibold">{L("Continue with Google", "Google দিয়ে চালিয়ে যান")}</button>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">{L("Email", "ইমেইল")}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
        <label className="block text-sm">{L("Password", "পাসওয়ার্ড")}<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={input} /></label>
        <button disabled={busy} className="w-full rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50">{mode === "in" ? L("Sign in", "সাইন ইন") : L("Create account", "অ্যাকাউন্ট তৈরি")}</button>
      </form>
      <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="mt-3 text-xs text-highlight hover:underline">{mode === "in" ? L("No account? Create one", "অ্যাকাউন্ট নেই? তৈরি করুন") : L("Have an account? Sign in", "অ্যাকাউন্ট আছে? সাইন ইন")}</button>
    </div>
  );
}
