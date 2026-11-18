import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";

export const Route = createFileRoute("/forgot-password")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Reset your password | VerifAI" }, { name: "description", content: "Get a link to reset your VerifAI password." }, { property: "og:title", content: "Reset your password | VerifAI" }, { property: "og:description", content: "Get a password reset link." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Forgot,
});

function Forgot() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [email, setEmail] = useState(""); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) toast.error(error.message); else setSent(true);
  };
  return (
    <div>
      <PageHeader eyebrow="VerifAI" title={L("Forgot your password?", "পাসওয়ার্ড ভুলে গেছেন?")} />
      <Section>
        <div className="surface rounded-2xl p-6 max-w-md" aria-live="polite">
          {sent ? <p>{L("If an account exists for that email, a reset link is on its way.", "ওই ইমেইলে অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে।")}</p> : (
            <form onSubmit={submit} className="space-y-3">
              <label className="block text-sm">{L("Email", "ইমেইল")}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl bg-muted border border-border px-3 py-2 text-sm mt-1" /></label>
              <button disabled={busy} className="btn-primary w-full justify-center">{L("Send reset link", "রিসেট লিংক পাঠান")}</button>
            </form>
          )}
        </div>
      </Section>
    </div>
  );
}
