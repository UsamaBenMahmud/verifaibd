import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLang, t } from "@/lib/i18n";

export function AccountSettings({ email }: { email: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [cur, setCur] = useState(""); const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: cur } as { password: string });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success(L("Password changed", "পাসওয়ার্ড পরিবর্তন হয়েছে")); setCur(""); setPw(""); }
  };
  const input = "w-full rounded-xl bg-muted border border-border px-3 py-2 text-sm mt-1";
  return (
    <div className="surface rounded-2xl p-6">
      <h2 className="font-display text-lg font-semibold">{L("Account settings", "অ্যাকাউন্ট সেটিংস")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{L("Email:", "ইমেইল:")} {email}</p>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2 max-w-xl">
        <label className="text-sm">{L("Current password", "বর্তমান পাসওয়ার্ড")}<input type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} className={input} /></label>
        <label className="text-sm">{L("New password", "নতুন পাসওয়ার্ড")}<input type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={input} /></label>
        <button disabled={busy} className="btn-secondary sm:col-span-2 justify-self-start">{L("Change password", "পাসওয়ার্ড পরিবর্তন")}</button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">{L("Signed up with Google? Use Forgot password on the sign-in page to set one.", "Google দিয়ে সাইন আপ করেছেন? সাইন-ইন পাতার 'পাসওয়ার্ড ভুলে গেছেন' দিয়ে পাসওয়ার্ড সেট করুন।")}</p>
    </div>
  );
}
