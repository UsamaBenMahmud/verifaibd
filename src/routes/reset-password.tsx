import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Choose a new password | VerifAI" }, { name: "description", content: "Set a new password for your VerifAI account." }, { property: "og:title", content: "Choose a new password | VerifAI" }, { property: "og:description", content: "Set a new VerifAI password." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Reset,
});

function Reset() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const nav = useNavigate();
  const [ready, setReady] = useState(false); const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "PASSWORD_RECOVERY") setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success(L("Password updated", "পাসওয়ার্ড আপডেট হয়েছে")); nav({ to: "/dashboard", replace: true }); }
  };
  return (
    <div>
      <PageHeader eyebrow="VerifAI" title={L("Choose a new password", "নতুন পাসওয়ার্ড দিন")} />
      <Section>
        <div className="surface rounded-2xl p-6 max-w-md">
          {!ready ? <p className="text-sm text-muted-foreground">{L("Open this page from the reset link in your email.", "ইমেইলের রিসেট লিংক থেকে এই পাতা খুলুন।")}</p> : (
            <form onSubmit={submit} className="space-y-3">
              <label className="block text-sm">{L("New password", "নতুন পাসওয়ার্ড")}<input type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className="w-full rounded-xl bg-muted border border-border px-3 py-2 text-sm mt-1" /></label>
              <button disabled={busy} className="btn-primary w-full justify-center">{L("Save password", "পাসওয়ার্ড সংরক্ষণ")}</button>
            </form>
          )}
        </div>
      </Section>
    </div>
  );
}
