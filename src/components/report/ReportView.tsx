// Forensic report built ONLY from fields the Space returned (blocks hide when a field is missing).
import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, XCircle, Loader2, Download, FileText, Link2, HelpCircle, Upload } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useLang, t } from "@/lib/i18n";
import type { Report, Verdict } from "@/lib/report";
import { canonicalPayload, sha256Hex, verifySignature } from "@/lib/receiptCrypto";
import { submitFeedback } from "@/lib/trust.functions";
import { PrivacyLedger, type Ledger } from "@/components/detect/PrivacyLedger";
import { ScoreRing } from "./ScoreRing";
import { ReviewAndEmbed } from "./ReviewAndEmbed";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type StoredReport = Report & { explanation?: { en: string; bn: string } };
export type ReceiptRow = {
  id: string; media_sha256: string; verdict: string; score: number; model_version: string;
  signature: string; key_id: string; signed_payload: string; created_at: string;
  consent_at: string | null; analyzed_at: string; media_deleted_at: string; signed_at: string;
  report: StoredReport | null;
};

const VERDICT: Record<Verdict, { en: string; bn: string; text: string; ring: string; border: string }> = {
  fake: { en: "Likely Fake", bn: "সম্ভবত ভুয়া", text: "text-fake", ring: "text-fake", border: "border-fake/50" },
  real: { en: "Likely Real", bn: "সম্ভবত আসল", text: "text-real", ring: "text-real", border: "border-real/50" },
  uncertain: { en: "Uncertain", bn: "অনিশ্চিত", text: "text-uncertain", ring: "text-uncertain", border: "border-uncertain/50" },
};

function confidenceLabel(p: number, lang: "en" | "bn") {
  const d = Math.abs(p - 0.5);
  if (d >= 0.4) return t("High confidence", "উচ্চ আস্থা", lang);
  if (d >= 0.2) return t("Moderate confidence", "মাঝারি আস্থা", lang);
  return t("Low confidence", "কম আস্থা", lang);
}

export function ReportView({ receipt, rawHf }: { receipt: ReceiptRow; rawHf?: unknown }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const rep: StoredReport = receipt.report ?? {
    verdict: Number(receipt.score) >= 0.6 ? "fake" : Number(receipt.score) <= 0.4 ? "real" : "uncertain",
    score: Number(receipt.score),
    model_version: receipt.model_version,
  };
  const v = VERDICT[rep.verdict];
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  useEffect(() => {
    const u = `${window.location.origin}/report/${receipt.id}`;
    setUrl(u);
    QRCode.toDataURL(u, { margin: 1, width: 200 }).then(setQr).catch(() => {});
  }, [receipt.id]);

  const summary: Array<[string, string]> = [];
  if (rep.frames_analyzed !== undefined) summary.push([L("Frames analyzed", "বিশ্লেষিত ফ্রেম"), String(rep.frames_analyzed)]);
  if (rep.duration_s !== undefined) summary.push([L("Duration", "দৈর্ঘ্য"), `${rep.duration_s.toFixed(1)} s`]);
  if (rep.resolution) summary.push([L("Resolution", "রেজোলিউশন"), rep.resolution]);
  if (rep.fps !== undefined) summary.push(["FPS", String(rep.fps)]);
  if (rep.processing_ms !== undefined) summary.push([L("Processing time", "প্রসেসিং সময়"), `${(rep.processing_ms / 1000).toFixed(1)} s`]);
  if (rep.audio_used !== undefined) summary.push([L("Audio used", "অডিও ব্যবহৃত"), rep.audio_used ? L("Yes", "হ্যাঁ") : L("No", "না")]);
  summary.push([L("Model version", "মডেল সংস্করণ"), rep.model_version]);

  const json = JSON.stringify({ report_id: receipt.id, created_at: receipt.created_at, media_sha256: receipt.media_sha256, report: rep, receipt: { signature: receipt.signature, key_id: receipt.key_id, signed_payload: receipt.signed_payload }, ...(rawHf !== undefined ? { raw_space_output: rawHf } : {}) }, null, 2);

  const download = (name: string, data: Blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(data);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const pdf = async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF();
    let y = 18;
    const line = (s: string, size = 11) => { doc.setFontSize(size); for (const l of doc.splitTextToSize(s, 180)) { doc.text(l, 15, y); y += size * 0.5 + 1; } };
    line("VerifAI forensic report", 18); y += 2;
    line(`Report ID: ${receipt.id}`); line(`Created: ${receipt.created_at}`);
    line(`Verdict: ${v.en}  ·  Fake probability ${(rep.score * 100).toFixed(1)}%`, 13);
    line("Automated estimate, not proof."); y += 2;
    summary.forEach(([k, val]) => line(`${k}: ${val}`));
    if (rep.signals) Object.entries(rep.signals).forEach(([k, val]) => line(`Signal ${k}: ${((val ?? 0) * 100).toFixed(1)}%`));
    if (rep.explanation?.en) { y += 2; line("Explanation", 13); line(rep.explanation.en); }
    y += 2; line("Authenticity receipt (Ed25519, tamper-evident signature, not a blockchain)", 12);
    line(`SHA-256: ${receipt.media_sha256}`, 9); line(`Key: ${receipt.key_id}`, 9); line(`Signature: ${receipt.signature}`, 9);
    line(`Verify: ${url}`, 9);
    y += 2; line("Limitations: limited generalization to unseen deepfake methods; not adversarially robust.", 9);
    download(`verifai-report-${receipt.id}.pdf`, doc.output("blob"));
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><ExplainScoreDrawer /><HelpDrawer /></div>

      {/* Verdict */}
      <section className={`glass rounded-2xl border p-6 sm:p-8 ${v.border}`} aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <ScoreRing value={rep.score} colorClass={v.ring} label={L("fake probability", "ভুয়া সম্ভাবনা")} />
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{L("Verdict", "ফলাফল")}</p>
            <h2 className={`font-display text-3xl sm:text-4xl font-bold ${v.text}`}>{L(v.en, v.bn)}</h2>
            <p className="mt-1 text-sm">{confidenceLabel(rep.score, lang)}</p>
            <p className="mt-3 text-sm text-muted-foreground">{L("Automated estimate, not proof.", "স্বয়ংক্রিয় অনুমান, প্রমাণ নয়।")}</p>
            {rep.space_note && <p className="mt-2 text-xs text-muted-foreground max-w-xl">{L("Model note", "মডেলের নোট")}: {rep.space_note}</p>}
            {rep.space_verdict_text && <p className="mt-1 text-xs font-mono text-muted-foreground">{L("Space output", "Space আউটপুট")}: {rep.space_verdict_text}</p>}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Summary */}
        <section className="surface rounded-2xl p-6 lg:col-span-1">
          <h3 className="font-display font-semibold">{L("What was analyzed", "কী বিশ্লেষণ হয়েছে")}</h3>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {summary.map(([k, val]) => (
              <div key={k} className="rounded-xl bg-muted p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 font-mono break-all">{val}</dd></div>
            ))}
          </dl>
        </section>

        {/* Explanation */}
        {rep.explanation && (rep.explanation.en || rep.explanation.bn) && (
          <section className="surface rounded-2xl p-6 lg:col-span-2">
            <h3 className="font-display font-semibold">{L("Plain-language explanation", "সহজ ভাষায় ব্যাখ্যা")}</h3>
            <p className="text-xs text-muted-foreground">{L("Written by Google Gemini (via Lovable AI) from the numbers above only.", "শুধু উপরের সংখ্যা থেকে Google Gemini (Lovable AI-এর মাধ্যমে) লিখেছে।")}</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-muted p-4"><div className="text-xs text-muted-foreground mb-1">বাংলা</div><p lang="bn" className="text-sm leading-relaxed font-bangla">{rep.explanation.bn}</p></div>
              <div className="rounded-xl bg-muted p-4"><div className="text-xs text-muted-foreground mb-1">English</div><p className="text-sm leading-relaxed">{rep.explanation.en}</p></div>
            </div>
          </section>
        )}
      </div>

      {/* Frame timeline */}
      {rep.frame_scores && rep.frame_scores.length > 0 && (
        <section className="surface rounded-2xl p-6">
          <h3 className="font-display font-semibold">{L("Frame timeline", "ফ্রেম টাইমলাইন")}</h3>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rep.frame_scores.map((f) => ({ t: f.t, p: Math.round(f.p_fake * 1000) / 10 }))}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="t" unit="s" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis domain={[0, 100]} unit="%" stroke="var(--muted-foreground)" fontSize={11} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12 }} />
                <Area dataKey="p" name={L("Fake %", "ভুয়া %")} stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {rep.frame_scores.some((f) => f.thumb) && (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[...rep.frame_scores].filter((f) => f.thumb).sort((a, b) => b.p_fake - a.p_fake).slice(0, 4).map((f) => (
                <a key={f.t} href={f.thumb} target="_blank" rel="noopener noreferrer" className="rounded-xl overflow-hidden border border-border">
                  <img src={f.thumb} alt={`Frame at ${f.t}s, ${(f.p_fake * 100).toFixed(0)}% fake`} className="w-full aspect-video object-cover" />
                  <div className="p-2 text-xs font-mono">{f.t}s · {(f.p_fake * 100).toFixed(0)}%</div>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Signals */}
      {rep.signals && Object.keys(rep.signals).length > 0 && (
        <section className="surface rounded-2xl p-6">
          <h3 className="font-display font-semibold">{L("Signal breakdown", "সংকেত বিশ্লেষণ")}</h3>
          <div className="mt-4 space-y-3">
            {(Object.entries(rep.signals) as Array<[string, number]>).map(([k, val]) => (
              <div key={k}>
                <div className="flex justify-between text-sm"><span className="capitalize">{k}</span><span className="font-mono">{(val * 100).toFixed(1)}%</span></div>
                <div className="mt-1 h-2 rounded bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${val * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="surface rounded-2xl p-6">
          <h3 className="font-display font-semibold">{L("What to do next", "এরপর কী করবেন")}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              L("Check the original source and who first posted it.", "মূল উৎস ও প্রথম কে পোস্ট করেছে তা দেখুন।"),
              L("Run a reverse image search on a key frame.", "একটি গুরুত্বপূর্ণ ফ্রেম দিয়ে রিভার্স ইমেজ সার্চ করুন।"),
              L("Ask the sender where the video came from.", "প্রেরককে জিজ্ঞাসা করুন ভিডিওটি কোথা থেকে এসেছে।"),
              L("Report harmful content to the platform or authorities.", "ক্ষতিকর কনটেন্ট প্ল্যাটফর্ম বা কর্তৃপক্ষকে জানান।"),
            ].map((s) => <li key={s} className="flex gap-2"><CheckCircle2 className="h-4 w-4 mt-0.5 text-highlight shrink-0" aria-hidden />{s}</li>)}
          </ul>
        </section>
        <section className="surface rounded-2xl p-6">
          <h3 className="font-display font-semibold">{L("Limitations", "সীমাবদ্ধতা")}</h3>
          <ul className="mt-3 list-disc pl-5 space-y-2 text-sm text-muted-foreground">
            <li>{L("Limited generalization to unseen deepfake methods.", "অদেখা ডিপফেক পদ্ধতিতে সীমিত সাধারণীকরণ।")}</li>
            <li>{L("Not robust against adversarial attacks.", "অ্যাডভারসারিয়াল আক্রমণের বিরুদ্ধে সুরক্ষিত নয়।")}</li>
          </ul>
        </section>
      </div>

      {/* Actions */}
      <section className="surface rounded-2xl p-6">
        <div className="flex flex-col md:flex-row gap-6 md:items-center">
          <div className="flex flex-wrap gap-2 flex-1">
            <button onClick={pdf} className="btn-secondary"><FileText className="h-4 w-4" />{L("Download PDF", "PDF ডাউনলোড")}</button>
            <button onClick={() => download(`verifai-report-${receipt.id}.json`, new Blob([json], { type: "application/json" }))} className="btn-secondary"><Download className="h-4 w-4" />{L("Download JSON", "JSON ডাউনলোড")}</button>
            <button onClick={async () => { try { await navigator.clipboard.writeText(url); toast.success(L("Link copied", "লিংক কপি হয়েছে")); } catch { toast.error("Copy failed"); } }} className="btn-secondary"><Link2 className="h-4 w-4" />{L("Copy share link", "শেয়ার লিংক কপি")}</button>
          </div>
          {qr && <img src={qr} alt={L("QR code linking to this report", "এই রিপোর্টের QR কোড")} className="h-28 w-28 rounded-xl bg-white p-1" />}
        </div>
        <Feedback id={receipt.id} />
      </section>

      <ReviewAndEmbed id={receipt.id} verdict={rep.verdict} createdAt={receipt.created_at} />

      {/* Ledger + receipt */}
      <section className="surface rounded-2xl p-6 space-y-4">
        <h3 className="font-display font-semibold">{L("Privacy ledger", "প্রাইভেসি লেজার")}</h3>
        <PrivacyLedger ledger={{ consent_at: receipt.consent_at, analyzed_at: receipt.analyzed_at, media_deleted_at: receipt.media_deleted_at, signed_at: receipt.signed_at } satisfies Ledger} />
      </section>
      <ReceiptCheck receipt={receipt} />
    </div>
  );
}

function Feedback({ id }: { id: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const send = useServerFn(submitFeedback);
  const [sent, setSent] = useState(false);
  const opts = [["yes", L("Yes", "হ্যাঁ")], ["no", L("No", "না")], ["not_sure", L("Not sure", "নিশ্চিত নই")]] as const;
  return (
    <div className="mt-6 border-t border-border pt-4" aria-live="polite">
      {sent ? <p className="text-sm text-muted-foreground">{L("Thanks — your answer is stored with the report ID only (no media).", "ধন্যবাদ — আপনার উত্তর শুধু রিপোর্ট আইডির সাথে রাখা হয়েছে (কোনো মিডিয়া নয়)।")}</p> : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{L("Was this correct?", "এটি কি সঠিক ছিল?")}</span>
          {opts.map(([k, label]) => (
            <button key={k} className="btn-secondary" onClick={async () => { try { await send({ data: { id, answer: k } }); setSent(true); } catch { toast.error(L("Could not save", "সংরক্ষণ করা যায়নি")); } }}>{label}</button>
          ))}
          <span className="text-xs text-muted-foreground">{L("Used only to improve the model.", "শুধু মডেল উন্নত করতে ব্যবহৃত।")}</span>
        </div>
      )}
    </div>
  );
}

function ReceiptCheck({ receipt: r }: { receipt: ReceiptRow }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [sig, setSig] = useState<"checking" | "valid" | "invalid">("checking");
  const [match, setMatch] = useState<null | boolean>(null);
  const [hashing, setHashing] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        const keys = await fetch("/.well-known/verifai-keys.json").then((x) => x.json());
        const k = (keys.keys as Array<{ kid: string; x: string }>).find((k) => k.kid === r.key_id);
        const expected = canonicalPayload({ id: r.id, media_sha256: r.media_sha256, verdict: r.verdict, score: Number(r.score), model_version: r.model_version, created_at: JSON.parse(r.signed_payload).created_at, key_id: r.key_id });
        setSig(!!k && expected === r.signed_payload && (await verifySignature(r.signed_payload, r.signature, k.x)) ? "valid" : "invalid");
      } catch { setSig("invalid"); }
    })();
  }, [r]);
  const onFile = async (f: File) => { setHashing(true); setMatch((await sha256Hex(await f.arrayBuffer())) === r.media_sha256); setHashing(false); };
  return (
    <section className="surface rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display font-semibold">{L("Authenticity receipt", "সত্যতার রসিদ")}</h3>
        <span className="text-xs text-muted-foreground">{L("Tamper-evident signature, not a blockchain.", "টেম্পার-এভিডেন্ট স্বাক্ষর, ব্লকচেইন নয়।")}</span>
      </div>
      <div aria-live="polite">
        {sig === "checking" && <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{L("Checking signature…", "স্বাক্ষর যাচাই হচ্ছে…")}</span>}
        {sig === "valid" && <span className="inline-flex items-center gap-2 rounded-full border border-real/50 px-3 py-1 text-sm text-real success-pop"><CheckCircle2 className="h-4 w-4" aria-hidden />{L("Ed25519 signature valid", "Ed25519 স্বাক্ষর বৈধ")}</span>}
        {sig === "invalid" && <span className="inline-flex items-center gap-2 rounded-full border border-fake/50 px-3 py-1 text-sm text-fake"><XCircle className="h-4 w-4" />{L("Signature could not be verified", "স্বাক্ষর যাচাই করা যায়নি")}</span>}
      </div>
      <dl className="grid gap-2 text-xs font-mono break-all">
        <div><dt className="text-muted-foreground">SHA-256</dt><dd>{r.media_sha256}</dd></div>
        <div><dt className="text-muted-foreground">Key</dt><dd>{r.key_id} · <a className="underline" href="/.well-known/verifai-keys.json">/.well-known/verifai-keys.json</a></dd></div>
      </dl>
      <label className="block cursor-pointer rounded-xl border-2 border-dashed border-border p-5 text-center text-sm hover:bg-accent">
        <Upload className="mx-auto h-5 w-5 mb-2" aria-hidden />
        {L("Drop the original file to check it matches. It is hashed in your browser and never uploaded.", "মিলিয়ে দেখতে মূল ফাইলটি দিন। এটি আপনার ব্রাউজারেই হ্যাশ হয়, আপলোড হয় না।")}
        <input type="file" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
      </label>
      <div aria-live="polite" className="text-sm">
        {hashing && L("Hashing…", "হ্যাশ হচ্ছে…")}
        {match === true && <span className="text-real">{L("Match: this is the exact file that was analyzed.", "মিলেছে: এটিই বিশ্লেষিত ফাইল।")}</span>}
        {match === false && <span className="text-fake">{L("No match: this file differs from the analyzed one.", "মেলেনি: ফাইলটি বিশ্লেষিত ফাইল থেকে আলাদা।")}</span>}
      </div>
    </section>
  );
}

function HelpDrawer() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  return (
    <Sheet>
      <SheetTrigger className="btn-secondary"><HelpCircle className="h-4 w-4" />{L("How to read this report", "রিপোর্ট কীভাবে পড়বেন")}</SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader><SheetTitle>{L("How to read this report", "রিপোর্ট কীভাবে পড়বেন")}</SheetTitle></SheetHeader>
        <div className="mt-4 space-y-4 text-sm text-muted-foreground px-4">
          <p><b className="text-foreground">{L("Fake probability", "ভুয়া সম্ভাবনা")}</b> — {L("the model's estimate (0–100%) that the face in the video was manipulated.", "ভিডিওর মুখ বিকৃত হওয়ার মডেলের অনুমান (০–১০০%)।")}</p>
          <p><b className="text-foreground">{L("Verdict", "ফলাফল")}</b> — {L("60% or more: Likely Fake. 40% or less: Likely Real. In between: Uncertain.", "৬০% বা বেশি: সম্ভবত ভুয়া। ৪০% বা কম: সম্ভবত আসল। মাঝামাঝি: অনিশ্চিত।")}</p>
          <p><b className="text-foreground">{L("Missing blocks", "অনুপস্থিত অংশ")}</b> — {L("we only show what the model actually returned. If a block is missing, the model did not provide that data.", "মডেল যা দেয় শুধু তাই দেখাই। কোনো অংশ না থাকলে মডেল সেই তথ্য দেয়নি।")}</p>
          <p><b className="text-foreground">{L("Receipt", "রসিদ")}</b> — {L("a digital signature over the file hash and verdict. Anyone can check it hasn't been altered.", "ফাইল হ্যাশ ও ফলাফলের উপর ডিজিটাল স্বাক্ষর। যে কেউ যাচাই করতে পারে এটি বদলানো হয়নি।")}</p>
          <p>{L("This is an automated estimate, not proof. Always confirm with other sources.", "এটি স্বয়ংক্রিয় অনুমান, প্রমাণ নয়। সবসময় অন্য উৎসে যাচাই করুন।")}</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ExplainScoreDrawer() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  return (
    <Sheet>
      <SheetTrigger className="btn-secondary"><HelpCircle className="h-4 w-4" />{L("Explain this score", "এই স্কোরের ব্যাখ্যা")}</SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader><SheetTitle>{L("Explain this score", "এই স্কোরের ব্যাখ্যা")}</SheetTitle></SheetHeader>
        <div className="mt-4 space-y-4 text-sm text-muted-foreground px-4">
          <p><b className="text-foreground">{L("What the score means", "স্কোরের অর্থ")}</b> — {L("It is how likely our model thinks the video was manipulated, from 0% (looks real) to 100% (looks fake). It is a probability, not a measurement of truth.", "মডেলের ধারণায় ভিডিওটি বিকৃত হওয়ার সম্ভাবনা, ০% (আসল মনে হয়) থেকে ১০০% (ভুয়া মনে হয়)। এটি সম্ভাবনা, সত্যের পরিমাপ নয়।")}</p>
          <p><b className="text-foreground">{L("What Uncertain means", "অনিশ্চিত মানে কী")}</b> — {L("Between 40% and 60% the model cannot lean either way. Treat it as \"we don't know\" and check other sources.", "৪০% থেকে ৬০%-এর মধ্যে মডেল কোনো দিকে ঝুঁকতে পারে না। একে \"জানা নেই\" ধরুন এবং অন্য উৎসে যাচাই করুন।")}</p>
          <p><b className="text-foreground">{L("Why it is not proof", "কেন এটি প্রমাণ নয়")}</b> — {L("Models make mistakes, especially on new kinds of fakes, low quality, heavy compression or unusual lighting. A score can be wrong in both directions, so never use it alone to accuse anyone or as legal evidence.", "মডেল ভুল করে, বিশেষ করে নতুন ধরনের ভুয়া, নিম্নমান, বেশি কম্প্রেশন বা অস্বাভাবিক আলোতে। স্কোর দুই দিকেই ভুল হতে পারে, তাই কাউকে অভিযুক্ত করতে বা আইনি প্রমাণ হিসেবে একা ব্যবহার করবেন না।")}</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
