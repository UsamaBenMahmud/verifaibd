import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getReceipt } from "@/lib/trust.functions";
import { ReportView, type ReceiptRow } from "@/components/report/ReportView";
import { useLang, t } from "@/lib/i18n";
import { SAMPLE_RECEIPT_ID } from "@/lib/links";

/** Shows the real, stored report produced by the bundled sample clip. */
export function CaseWalkthrough() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [r, setR] = useState<ReceiptRow | null | undefined>(undefined);
  useEffect(() => { getReceipt({ data: { id: SAMPLE_RECEIPT_ID } }).then((x) => setR(x as unknown as ReceiptRow | null)).catch(() => setR(null)); }, []);
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <div className="surface rounded-2xl p-5"><p className="text-xs font-mono text-muted-foreground">{L("Input", "ইনপুট")}</p>
          <video src="/samples/sample-interview.mp4" controls preload="none" className="mt-2 w-full rounded-lg" aria-label={L("Sample interview clip", "নমুনা সাক্ষাৎকার ক্লিপ")} />
          <p className="mt-2 text-xs text-muted-foreground">{L("Public interview excerpt (Novara Media, CC BY 3.0).", "পাবলিক সাক্ষাৎকারের অংশ (Novara Media, CC BY 3.0)।")}</p></div>
        <div className="surface rounded-2xl p-5 md:col-span-2 text-sm text-muted-foreground space-y-2">
          <p className="text-xs font-mono">{L("What happened", "কী ঘটেছে")}</p>
          <p>{L("This clip is a real, unedited interview — yet the model scored it Likely Fake. That is an honest example of a false positive on footage unlike its training data.", "এই ক্লিপটি আসল, সম্পাদনাহীন সাক্ষাৎকার—তবু মডেল একে 'সম্ভবত ভুয়া' বলেছে। প্রশিক্ষণ ডেটার থেকে ভিন্ন ফুটেজে এটি ভুল ইতিবাচকের সৎ উদাহরণ।")}</p>
          <p>{L("It is why every report says \"Automated estimate, not proof\" and offers human review.", "এজন্যই প্রতিটি রিপোর্টে লেখা থাকে \"স্বয়ংক্রিয় অনুমান, প্রমাণ নয়\" এবং মানব পর্যালোচনার সুযোগ থাকে।")}</p>
          <Link to="/report/$id" params={{ id: SAMPLE_RECEIPT_ID }} className="underline text-foreground">{L("Open the full report", "পূর্ণ রিপোর্ট খুলুন")}</Link>
        </div>
      </div>
      {r === undefined && <div className="skeleton h-64 w-full" aria-busy="true" aria-label={L("Loading report", "রিপোর্ট লোড হচ্ছে")} />}
      {r === null && <p className="text-sm text-muted-foreground">{L("The sample report is not available right now.", "নমুনা রিপোর্ট এখন পাওয়া যাচ্ছে না।")}</p>}
      {r && <ReportView receipt={r} />}
    </div>
  );
}
