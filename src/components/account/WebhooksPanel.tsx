import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useLang, t } from "@/lib/i18n";
import { listWebhooks, createWebhook, deleteWebhook } from "@/lib/account.functions";

type Data = Awaited<ReturnType<typeof listWebhooks>>;

export function WebhooksPanel() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const list = useServerFn(listWebhooks), create = useServerFn(createWebhook), del = useServerFn(deleteWebhook);
  const [d, setD] = useState<Data | null>(null);
  const [url, setUrl] = useState("");
  const [ev, setEv] = useState<string[]>(["analysis.completed"]);
  const [secret, setSecret] = useState("");
  const load = () => list().then(setD).catch(() => toast.error(L("Could not load webhooks", "ওয়েবহুক লোড হয়নি")));
  useEffect(() => { load(); }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r = await create({ data: { url, events: ev as ("analysis.completed" | "credits.low")[] } }); setSecret(r.secret); setUrl(""); load(); }
    catch (err) { toast.error(err instanceof Error ? err.message : "Error"); }
  };
  const toggle = (x: string) => setEv((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]));
  return (
    <div className="surface rounded-2xl p-6 space-y-4">
      <h3 className="font-display text-lg font-semibold">{L("Webhooks", "ওয়েবহুক")}</h3>
      <p className="text-sm text-muted-foreground">{L("We POST a JSON payload signed with HMAC-SHA256. Verify X-VerifAI-Signature = sha256=HMAC(secret, timestamp + \".\" + body). Failed deliveries are retried with growing gaps, up to 6 attempts.", "আমরা HMAC-SHA256 স্বাক্ষরিত JSON পাঠাই। X-VerifAI-Signature = sha256=HMAC(secret, timestamp + \".\" + body) যাচাই করুন। ব্যর্থ হলে ক্রমবর্ধমান বিরতিতে সর্বোচ্চ ৬ বার পুনরায় চেষ্টা হয়।")}</p>
      <form onSubmit={add} className="space-y-2">
        <input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.org/verifai-hook" aria-label="Webhook URL" className="w-full rounded-xl bg-muted border border-[color:var(--border)] px-3 py-2 text-sm" />
        <div className="flex gap-4 text-sm flex-wrap">
          {["analysis.completed", "credits.low"].map((x) => <label key={x} className="inline-flex items-center gap-2"><input type="checkbox" checked={ev.includes(x)} onChange={() => toggle(x)} /> <code>{x}</code></label>)}
        </div>
        <button className="rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold">{L("Add webhook", "ওয়েবহুক যোগ")}</button>
      </form>
      {secret && <div className="rounded-xl border border-primary/50 bg-primary/10 p-3 text-sm"><p>{L("Signing secret — copy it now, it won't be shown again:", "স্বাক্ষর সিক্রেট — এখনই কপি করুন, আর দেখানো হবে না:")}</p><code className="break-all">{secret}</code></div>}
      {d?.hooks.map((h) => (
        <div key={h.id} className="flex justify-between gap-3 text-sm border-t border-border pt-3 flex-wrap">
          <span className="break-all">{h.url} <span className="text-muted-foreground">({h.events.join(", ")})</span></span>
          <button onClick={() => del({ data: { id: h.id } }).then(load)} className="text-xs text-fake hover:underline">{L("Delete", "মুছুন")}</button>
        </div>
      ))}
      {!!d?.deliveries.length && (
        <div className="overflow-x-auto"><p className="text-sm font-medium mb-2">{L("Delivery log", "ডেলিভারি লগ")}</p>
          <table className="w-full text-xs"><thead className="text-left text-muted-foreground"><tr><th className="p-2">{L("Time", "সময়")}</th><th className="p-2">Event</th><th className="p-2">{L("Status", "অবস্থা")}</th><th className="p-2">HTTP</th><th className="p-2">{L("Attempts", "চেষ্টা")}</th></tr></thead>
            <tbody>{d.deliveries.map((x) => <tr key={x.id} className="border-t border-border"><td className="p-2">{x.created_at.slice(0, 16).replace("T", " ")}</td><td className="p-2 font-mono">{x.event}</td><td className="p-2">{x.status}</td><td className="p-2">{x.last_status_code ?? "—"}</td><td className="p-2">{x.attempts}</td></tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}
