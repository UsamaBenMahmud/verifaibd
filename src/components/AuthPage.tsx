import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { SignIn } from "@/components/SignIn";
import { useLang, t } from "@/lib/i18n";

/** Only same-origin paths are allowed as a post-login destination. */
export function safeNext(): string {
  const n = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

export function AuthPage({ mode }: { mode: "in" | "up" }) {
  const { lang } = useLang();
  const nav = useNavigate();
  useEffect(() => {
    const go = () => nav({ href: safeNext(), replace: true });
    supabase.auth.getSession().then(({ data }) => { if (data.session) go(); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_IN" && s) go(); });
    return () => data.subscription.unsubscribe();
  }, [nav]);
  return (
    <div>
      <PageHeader eyebrow="VerifAI" title={mode === "up" ? t("Create your free account", "বিনামূল্যে অ্যাকাউন্ট খুলুন", lang) : t("Sign in", "সাইন ইন", lang)} intro={t("Get 10 free credits after you confirm your email.", "ইমেইল নিশ্চিত করার পর ১০টি ফ্রি ক্রেডিট পান।", lang)} />
      <Section><SignIn initial={mode} redirect={safeNext()} /></Section>
    </div>
  );
}
