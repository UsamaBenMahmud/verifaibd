import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getReceipt } from "@/lib/trust.functions";
import { ReportView, type ReceiptRow } from "@/components/report/ReportView";
import { useLang, t } from "@/lib/i18n";
import { SAMPLE_RECEIPT_ID, REAL_CLIP_REPORT_URL, SYNTHETIC_CLIP_REPORT_URL } from "@/lib/links";

type Truth = "real" | "fake";
const idFrom = (url: string) => url.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0] ?? null;

/** Extra examples appear only when their report URLs are set in links.ts. */
const EXTRA: { id: string; truth: Truth; en: string; bn: string }[] = [
  { url: REAL_CLIP_REPORT_URL, truth: "real" as Truth, en: "Authentic clip", bn: "আসল ক্লিপ" },
  { url: SYNTHETIC_CLIP_REPORT_URL, truth: "fake" as Truth, en: "Synthetic clip", bn: "কৃত্রিম ক্লিপ" },
].flatMap((x) => { const id = idFrom(x.url); return id ? [{ id, truth: x.truth, en: x.en, bn: x.bn }] : []; });

const verdictOf = (v?: string | null) => (!v ? null : v.includes("FAKE") ? "fake" : v.includes("REAL") ? "real" : "uncertain");

function useReceipt(id: string) {
  const [r, setR] = useState<ReceiptRow | null | undefined>(undefined);
  useEffect(() => { getReceipt({ data: { id } }).then((x) => setR(x as unknown as ReceiptRow | null)).catch(() => setR(null)); }, [id]);
  return r;
}

export function CaseWalkthrough() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const failure = useReceipt(SAMPLE_RECEIPT_ID);
  const label = (v: string | null) => v === "fake" ? L("Likely Fake", "সম্ভবত ভুয়া") : v === "real" ? L("Likely Real", "সম্ভবত আসল") : v === "uncertain" ? L("Uncertain", "অনিশ্চিত") : "—";
  const rows = [
    ...EXTRA.map((e) => ({ id: e.id, name: L(e.en, e.bn), truth: e.truth as string })),
    { id: SAMPLE_RECEIPT_ID, name: L("Known failure case", "জানা ব্যর্থতার উদাহরণ"), truth: "real" },
  ];
  return (
    <div className="space-y-8">
      {EXTRA.map((e) => <Example key={e.id} id={e.id} title={L(e.en, e.bn)} truth={label(e.truth)} />)}

      <div>
        <h3 className="font-display text-lg font-semibold mb-3">{L("Known failure case", "জানা ব্যর্থতার উদাহরণ")}</h3>
        <div className="grid gap-4 md:grid-cols-3 mb-6">
          <div className="surface rounded-2xl p-5"><p className="text-xs font-mono text-muted-foreground">{L("Input", "ইনপুট")}</p>
            <video src="/samples/sample-interview.mp4" controls preload="none" className="mt-2 w-full rounded-lg" aria-label={L("Sample interview clip", "নমুনা সাক্ষাৎকার ক্লিপ")} />
            <p className="mt-2 text-xs text-muted-foreground">{L("Public interview excerpt (Novara Media, CC BY 3.0).", "পাবলিক সাক্ষাৎকারের অংশ (Novara Media, CC BY 3.0)।")}</p></div>
          <div className="surface rounded-2xl p-5 md:col-span-2 text-sm text-muted-foreground space-y-2">
            <p className="text-xs font-mono">{L("What happened", "কী ঘটেছে")}</p>
            <p>{L("This public interview is not known to be manipulated, yet the model scored it Likely Fake — most likely a false positive on footage unlike its training data.", "এই পাবলিক সাক্ষাৎকারটি বিকৃত বলে জানা নেই, তবু মডেল একে 'সম্ভবত ভুয়া' বলেছে—প্রশিক্ষণ ডেটার থেকে ভিন্ন ফুটেজে সম্ভবত ভুল ইতিবাচক।")}</p>
            <p>{L("It is why every report says \"Automated estimate, not proof\" and offers human review.", "এজন্যই প্রতিটি রিপোর্টে লেখা থাকে \"স্বয়ংক্রিয় অনুমান, প্রমাণ নয়\" এবং মানব পর্যালোচনার সুযোগ থাকে।")}</p>
            <Link to="/report/$id" params={{ id: SAMPLE_RECEIPT_ID }} className="underline text-foreground">{L("Open the full report", "পূর্ণ রিপোর্ট খুলুন")}</Link>
          </div>
        </div>
        {failure === undefined && <div className="skeleton h-64 w-full" role="status" aria-label={L("Loading report", "রিপোর্ট লোড হচ্ছে")} />}
        {failure === null && <p className="text-sm text-muted-foreground">{L("The sample report is not available right now.", "নমুনা রিপোর্ট এখন পাওয়া যাচ্ছে না।")}</p>}
        {failure && <ReportView receipt={failure} />}
      </div>

      <div className="surface rounded-2xl overflow-x-auto" role="region" aria-label={L("Verdict vs. ground truth", "ফলাফল বনাম প্রকৃত সত্য")} tabIndex={0}>
        <table className="w-full text-sm">
          <caption className="text-left p-4 font-medium">{L("Verdict vs. ground truth", "ফলাফল বনাম প্রকৃত সত্য")}</caption>
          <thead className="text-left text-muted-foreground"><tr><th scope="col" className="p-3">{L("Example", "উদাহরণ")}</th><th scope="col" className="p-3">{L("Model verdict", "মডেলের ফলাফল")}</th><th scope="col" className="p-3">{L("Ground truth", "প্রকৃত সত্য")}</th><th scope="col" className="p-3">{L("Match", "মিল")}</th></tr></thead>
          <tbody>{rows.map((r) => <TruthRow key={r.id} {...r} label={label} L={L} />)}</tbody>
        </table>
      </div>
    </div>
  );
}

function Example({ id, title, truth }: { id: string; title: string; truth: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const r = useReceipt(id);
  return (
    <div>
      <h3 className="font-display text-lg font-semibold mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-3">{L("Correct answer:", "সঠিক উত্তর:")} {truth} · <Link to="/report/$id" params={{ id }} className="underline">{L("Open the full report", "পূর্ণ রিপোর্ট খুলুন")}</Link></p>
      {r === undefined && <div className="skeleton h-64 w-full" role="status" aria-label={L("Loading report", "রিপোর্ট লোড হচ্ছে")} />}
      {r && <ReportView receipt={r} />}
    </div>
  );
}

function TruthRow({ id, name, truth, label, L }: { id: string; name: string; truth: string; label: (v: string | null) => string; L: (en: string, bn: string) => string }) {
  const r = useReceipt(id);
  const v = verdictOf((r as { verdict?: string } | null | undefined)?.verdict);
  return (
    <tr className="border-t border-border">
      <th scope="row" className="p-3 text-left font-medium">{name}</th>
      <td className="p-3">{r === undefined ? "…" : label(v)}</td>
      <td className="p-3">{label(truth)}</td>
      <td className={`p-3 ${v === truth ? "text-real" : "text-fake"}`}>{r === undefined ? "" : v === truth ? L("Correct", "সঠিক") : L("Wrong", "ভুল")}</td>
    </tr>
  );
}
