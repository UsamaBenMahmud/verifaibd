import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { joinPilot } from "@/lib/pilot.functions";
import { pilotSchema, ORG_TYPES } from "@/lib/pilot";
import { useLang, t } from "@/lib/i18n";

const TYPE_LABEL: Record<(typeof ORG_TYPES)[number], [string, string]> = {
  ngo: ["NGO", "এনজিও"], newsroom: ["Newsroom / fact-checker", "নিউজরুম / ফ্যাক্ট-চেকার"], university: ["University", "বিশ্ববিদ্যালয়"],
  government: ["Government", "সরকারি"], company: ["Company", "প্রতিষ্ঠান"], other: ["Other", "অন্যান্য"],
};

export function PilotForm() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const send = useServerFn(joinPilot);
  const [f, setF] = useState({ name: "", organization: "", org_type: "ngo", use_case: "", email: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const inp = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = pilotSchema.safeParse(f);
    if (!p.success) { toast.error(L("Please fill every field (use case at least 10 characters) and tick consent.", "সব ঘর পূরণ করুন (ব্যবহার কমপক্ষে ১০ অক্ষর) এবং সম্মতিতে টিক দিন।")); return; }
    setBusy(true);
    try { await send({ data: p.data }); setDone(true); toast.success(L("Request received", "অনুরোধ পেয়েছি")); }
    catch { toast.error(L("Could not save. Please try again.", "সংরক্ষণ হয়নি। আবার চেষ্টা করুন।")); }
    finally { setBusy(false); }
  }

  if (done) return (
    <div className="surface rounded-2xl p-6 flex gap-3" role="status">
      <CheckCircle2 className="h-6 w-6 text-real shrink-0 success-pop" aria-hidden />
      <div><p className="font-semibold">{L("Thanks — your pilot request is saved.", "ধন্যবাদ — আপনার পাইলট অনুরোধ সংরক্ষিত হয়েছে।")}</p>
        <p className="text-sm text-muted-foreground mt-1">{L("The team reviews requests manually and will reply by email.", "দল নিজে অনুরোধ দেখে ইমেইলে উত্তর দেবে।")}</p></div>
    </div>
  );

  return (
    <form onSubmit={submit} className="surface rounded-2xl p-6 grid gap-4 sm:grid-cols-2">
      <label className="text-sm">{L("Name", "নাম")}<input className={inp} maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
      <label className="text-sm">{L("Organization", "প্রতিষ্ঠান")}<input className={inp} maxLength={150} value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} required /></label>
      <label className="text-sm">{L("Type", "ধরন")}
        <select className={inp} value={f.org_type} onChange={(e) => setF({ ...f, org_type: e.target.value })}>
          {ORG_TYPES.map((o) => <option key={o} value={o}>{L(...TYPE_LABEL[o])}</option>)}
        </select></label>
      <label className="text-sm">{L("Email", "ইমেইল")}<input type="email" className={inp} maxLength={255} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
      <label className="text-sm sm:col-span-2">{L("Use case", "ব্যবহারের উদ্দেশ্য")}<textarea className={inp} rows={3} maxLength={1000} value={f.use_case} onChange={(e) => setF({ ...f, use_case: e.target.value })} required /></label>
      <label className="text-sm sm:col-span-2 flex gap-2 items-start">
        <input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
        <span className="text-muted-foreground">{L("I agree that VerifAI stores these details to contact me about a pilot. Nothing else is done with them.", "পাইলট নিয়ে যোগাযোগের জন্য VerifAI এই তথ্য সংরক্ষণ করবে—এতে আমি সম্মত। অন্য কোনো কাজে ব্যবহার হবে না।")}</span>
      </label>
      <button disabled={busy} className="btn-primary sm:col-span-2 justify-center">{busy ? L("Sending…", "পাঠানো হচ্ছে…") : L("Request a pilot", "পাইলটের অনুরোধ")}</button>
    </form>
  );
}
