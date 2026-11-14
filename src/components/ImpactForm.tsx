import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { applyImpact, impactSchema } from "@/lib/account.functions";
import { useLang, t } from "@/lib/i18n";

export function ImpactForm() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const send = useServerFn(applyImpact);
  const [f, setF] = useState({ organization: "", org_type: "ngo", email: "", use_case: "", expected_volume: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const inp = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = impactSchema.safeParse({ ...f, expected_volume: Number(f.expected_volume) });
    if (!p.success) { toast.error(L("Please fill every field (use case at least 20 characters).", "সব ঘর পূরণ করুন (ব্যবহার কমপক্ষে ২০ অক্ষর)।")); return; }
    setBusy(true);
    try { await send({ data: p.data }); setDone(true); toast.success(L("Application received", "আবেদন পেয়েছি")); }
    catch { toast.error(L("Could not save. Please try again.", "সংরক্ষণ হয়নি। আবার চেষ্টা করুন।")); }
    finally { setBusy(false); }
  }
  if (done) return <div role="status" className="surface rounded-2xl p-6 flex gap-3 items-center"><CheckCircle2 className="h-5 w-5 text-real" /> {L("Thanks. We review every application and grant credits to the account that uses this email.", "ধন্যবাদ। প্রতিটি আবেদন পর্যালোচনা করে এই ইমেইলের অ্যাকাউন্টে ক্রেডিট দেওয়া হয়।")}</div>;
  return (
    <form onSubmit={submit} className="surface rounded-2xl p-6 grid gap-3 md:grid-cols-2">
      <label className="text-sm">{L("Organization", "প্রতিষ্ঠান")}<input className={inp} value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} maxLength={150} required /></label>
      <label className="text-sm">{L("Type", "ধরন")}<select className={inp} value={f.org_type} onChange={(e) => setF({ ...f, org_type: e.target.value })}>
        <option value="ngo">{L("NGO", "এনজিও")}</option><option value="newsroom">{L("Newsroom", "নিউজরুম")}</option><option value="fact_checker">{L("Fact-checker", "ফ্যাক্ট-চেকার")}</option><option value="university">{L("University", "বিশ্ববিদ্যালয়")}</option></select></label>
      <label className="text-sm">{L("Work email (same as your VerifAI account)", "কাজের ইমেইল (VerifAI অ্যাকাউন্টের মতো)")}<input type="email" className={inp} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={255} required /></label>
      <label className="text-sm">{L("Expected analyses per month", "মাসে আনুমানিক বিশ্লেষণ")}<input type="number" min={1} max={100000} className={inp} value={f.expected_volume} onChange={(e) => setF({ ...f, expected_volume: e.target.value })} required /></label>
      <label className="text-sm md:col-span-2">{L("Use case", "ব্যবহারের উদ্দেশ্য")}<textarea rows={4} className={inp} value={f.use_case} onChange={(e) => setF({ ...f, use_case: e.target.value })} maxLength={2000} required /></label>
      <button disabled={busy} className="md:col-span-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50">{L("Apply for impact credits", "ইমপ্যাক্ট ক্রেডিটের আবেদন")}</button>
    </form>
  );
}
