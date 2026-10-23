import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/pricing")({
  head: () => pageHead("Pricing | VerifAI", "Free for citizens, free pilots for approved NGOs and newsrooms, and per-verification Enterprise API pricing on request."),
  component: Pricing,
});

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  organization: z.string().trim().min(1).max(160),
  use_case: z.string().trim().min(1).max(1000),
  email: z.string().trim().email().max(254),
});

function Pricing() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const tiers = [
    { n: L("Citizen", "নাগরিক"), p: L("Free", "বিনামূল্যে"), d: L("Use the public demo, with fair-use limits.", "ন্যায্য-ব্যবহার সীমাসহ পাবলিক ডেমো।") },
    { n: L("Pilot", "পাইলট"), p: L("Free for approved NGOs and newsrooms", "অনুমোদিত এনজিও ও নিউজরুমের জন্য বিনামূল্যে"), d: L("API access and support for a pilot project.", "পাইলট প্রকল্পের জন্য API ও সহায়তা।") },
    { n: L("Enterprise API", "এন্টারপ্রাইজ API"), p: L("Per-verification pricing", "প্রতি যাচাই মূল্য"), d: L("Contact us for a quote.", "মূল্যের জন্য যোগাযোগ করুন।") },
  ];

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) { toast.error(L("Please fill every field with a valid email.", "সব ঘর সঠিক ইমেইলসহ পূরণ করুন।")); return; }
    setBusy(true);
    const { error } = await supabase.from("pilot_waitlist").insert(parsed.data);
    setBusy(false);
    if (error) { toast.error(L("Could not save. Please try again.", "সংরক্ষণ হয়নি। আবার চেষ্টা করুন।")); return; }
    setDone(true);
    toast.success(L("Thanks, you're on the pilot waitlist.", "ধন্যবাদ, আপনি পাইলট তালিকায় আছেন।"));
  };

  const input = "w-full rounded-md bg-muted border border-[color:var(--border)] px-3 py-2 text-sm";
  return (
    <div>
      <PageHeader eyebrow={L("Pricing", "প্রাইসিং")} title={L("Simple, honest tiers", "সহজ, স্বচ্ছ স্তর")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          {tiers.map((x) => (
            <div key={x.n} className="glass rounded-2xl p-6">
              <h2 className="font-display text-xl font-semibold">{x.n}</h2>
              <div className="mt-2 text-cyan font-semibold">{x.p}</div>
              <p className="mt-3 text-sm text-muted-foreground">{x.d}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section id="pilot" title={L("Join the pilot waitlist", "পাইলট তালিকায় যোগ দিন")}>
        {done ? (
          <p className="glass rounded-2xl p-6">{L("Thanks — we'll be in touch.", "ধন্যবাদ — আমরা যোগাযোগ করব।")}</p>
        ) : (
          <form onSubmit={submit} className="glass rounded-2xl p-6 grid gap-4 sm:grid-cols-2 max-w-3xl">
            <label className="text-sm">{L("Name", "নাম")}<input name="name" required maxLength={120} className={`${input} mt-1`} /></label>
            <label className="text-sm">{L("Organization", "প্রতিষ্ঠান")}<input name="organization" required maxLength={160} className={`${input} mt-1`} /></label>
            <label className="text-sm sm:col-span-2">{L("Use case", "ব্যবহারের ক্ষেত্র")}<textarea name="use_case" required maxLength={1000} rows={3} className={`${input} mt-1`} /></label>
            <label className="text-sm sm:col-span-2">{L("Email", "ইমেইল")}<input name="email" type="email" required maxLength={254} className={`${input} mt-1`} /></label>
            <button disabled={busy} className="sm:col-span-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-semibold min-h-[44px] disabled:opacity-50">
              {busy ? L("Saving…", "সংরক্ষণ হচ্ছে…") : L("Join waitlist", "তালিকায় যোগ দিন")}
            </button>
          </form>
        )}
      </Section>
    </div>
  );
}
