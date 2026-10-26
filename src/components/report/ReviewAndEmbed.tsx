import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { UserCheck, Code2 } from "lucide-react";
import { requestReview } from "@/lib/pilot.functions";
import { badgeHtml } from "@/lib/pilot";
import { useLang, t } from "@/lib/i18n";
import { SITE } from "@/lib/seo";

export function ReviewAndEmbed({ id, verdict, createdAt }: { id: string; verdict: "fake" | "real" | "uncertain"; createdAt: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const send = useServerFn(requestReview);
  const [email, setEmail] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const snippet = badgeHtml({ url: `${SITE}/report/${id}`, verdict, date: createdAt });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const r = await send({ data: { receipt_id: id, email } }); setTicket(r.ticket ?? "open"); toast.success(L("Review requested", "পর্যালোচনার অনুরোধ হয়েছে")); }
    catch { toast.error(L("Could not create the ticket.", "টিকিট তৈরি হয়নি।")); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="surface rounded-2xl p-6">
        <h3 className="font-display font-semibold flex items-center gap-2"><UserCheck className="h-4 w-4" />{L("Request human review", "মানব পর্যালোচনার অনুরোধ")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{L("A VerifAI analyst looks at this report. Add an email if you want a reply.", "একজন VerifAI বিশ্লেষক রিপোর্টটি দেখবেন। উত্তর চাইলে ইমেইল দিন।")}</p>
        {ticket ? <p className="mt-3 text-sm success-pop" role="status">{L("Ticket created", "টিকিট তৈরি হয়েছে")}: <span className="font-mono">{ticket}</span></p> : (
          <form onSubmit={submit} className="mt-3 flex flex-col sm:flex-row gap-2">
            <input type="email" maxLength={255} placeholder={L("Email (optional)", "ইমেইল (ঐচ্ছিক)")} value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            <button disabled={busy} className="btn-secondary">{L("Request review", "অনুরোধ করুন")}</button>
          </form>
        )}
      </section>
      <section className="surface rounded-2xl p-6">
        <h3 className="font-display font-semibold flex items-center gap-2"><Code2 className="h-4 w-4" />{L("Embed this result", "এই ফলাফল বসান")}</h3>
        <div className="mt-3 p-3 rounded-xl border border-border" dangerouslySetInnerHTML={{ __html: snippet }} />
        <textarea readOnly value={snippet} rows={3} className="mt-3 w-full rounded-xl border border-border bg-background p-2 font-mono text-xs" aria-label="Embed HTML" />
        <button className="btn-secondary mt-2" onClick={async () => { try { await navigator.clipboard.writeText(snippet); toast.success(L("Copied", "কপি হয়েছে")); } catch { toast.error("Copy failed"); } }}>{L("Copy HTML", "HTML কপি")}</button>
      </section>
    </div>
  );
}
