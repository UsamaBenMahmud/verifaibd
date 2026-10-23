import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Download, Upload, Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { PageHeader, Section } from "@/components/ui-kit";
import { PrivacyLedger } from "@/components/detect/PrivacyLedger";
import { useLang, t } from "@/lib/i18n";
import { getReceipt } from "@/lib/trust.functions";
import { canonicalPayload, sha256Hex, verifySignature } from "@/lib/receiptCrypto";

export const Route = createFileRoute("/verify/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const r = await getReceipt({ data: { id: params.id } });
    if (!r) throw notFound();
    return r;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `Receipt ${loaderData.id.slice(0, 8)} | VerifAI` : "Receipt | VerifAI" },
      { name: "description", content: "A signed VerifAI authenticity receipt. Check the signature and compare your file locally." },
      { property: "og:title", content: "VerifAI authenticity receipt" },
      { property: "og:description", content: "Tamper-evident digital signature. Check your file against it in your browser." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  notFoundComponent: () => <div className="mx-auto max-w-xl px-4 py-24 text-center"><h1 className="font-display text-2xl">Receipt not found</h1><p className="mt-2 text-muted-foreground">It may have been deleted by its owner.</p></div>,
  component: VerifyPage,
});

function VerifyPage() {
  const r = Route.useLoaderData();
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [sig, setSig] = useState<"checking" | "valid" | "invalid">("checking");
  const [match, setMatch] = useState<null | boolean>(null);
  const [hashing, setHashing] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const keys = await fetch("/.well-known/verifai-keys.json").then((x) => x.json());
        const k = (keys.keys as Array<{ kid: string; x: string }>).find((k) => k.kid === r.key_id);
        const expected = canonicalPayload({ id: r.id, media_sha256: r.media_sha256, verdict: r.verdict, score: Number(r.score), model_version: r.model_version, created_at: JSON.parse(r.signed_payload).created_at, key_id: r.key_id });
        const ok = !!k && expected === r.signed_payload && (await verifySignature(r.signed_payload, r.signature, k.x));
        setSig(ok ? "valid" : "invalid");
      } catch { setSig("invalid"); }
    })();
    QRCode.toDataURL(window.location.href, { margin: 1, width: 180 }).then(setQr).catch(() => {});
  }, [r]);

  const onFile = async (f: File) => {
    setHashing(true);
    const h = await sha256Hex(await f.arrayBuffer());
    setMatch(h === r.media_sha256);
    setHashing(false);
  };

  const download = () => {
    const blob = new Blob([JSON.stringify({ ...r, public_keys: "/.well-known/verifai-keys.json" }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `verifai-receipt-${r.id}.json`;
    a.click();
  };

  const fake = r.verdict === "FAKE";
  return (
    <div>
      <PageHeader eyebrow={L("Authenticity receipt", "সত্যতার রসিদ")} title={fake ? L("Likely deepfake", "সম্ভবত ডিপফেক") : L("Likely authentic", "সম্ভবত আসল")} intro={L("Tamper-evident digital signature. Not a blockchain.", "টেম্পার-এভিডেন্ট ডিজিটাল স্বাক্ষর। ব্লকচেইন নয়।")} />
      <Section>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="glass rounded-2xl p-6 lg:col-span-2 space-y-4">
            <div aria-live="polite">
              {sig === "checking" && <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {L("Checking signature…", "স্বাক্ষর যাচাই হচ্ছে…")}</span>}
              {sig === "valid" && <span className="inline-flex items-center gap-2 rounded-full border border-cyan/50 bg-cyan/10 px-3 py-1 text-sm text-cyan"><CheckCircle2 className="h-4 w-4" /> {L("Signature valid", "স্বাক্ষর বৈধ")}</span>}
              {sig === "invalid" && <span className="inline-flex items-center gap-2 rounded-full border border-danger/50 bg-danger/10 px-3 py-1 text-sm text-danger"><XCircle className="h-4 w-4" /> {L("Signature NOT valid", "স্বাক্ষর বৈধ নয়")}</span>}
            </div>
            <dl className="grid sm:grid-cols-2 gap-3 text-sm">
              {[
                [L("Verdict", "ফলাফল"), r.verdict],
                [L("Fake score", "ভুয়া স্কোর"), `${(Number(r.score) * 100).toFixed(1)}%`],
                [L("Model version", "মডেল সংস্করণ"), r.model_version],
                [L("Key ID", "কী আইডি"), r.key_id],
                [L("Issued", "ইস্যু"), new Date(r.created_at).toLocaleString()],
                ["Receipt ID", r.id],
              ].map(([k, v]) => <div key={k}><dt className="text-muted-foreground text-xs">{k}</dt><dd className="font-mono break-all">{v}</dd></div>)}
              <div className="sm:col-span-2"><dt className="text-muted-foreground text-xs">SHA-256</dt><dd className="font-mono text-xs break-all">{r.media_sha256}</dd></div>
            </dl>
            <button onClick={download} className="inline-flex items-center gap-2 rounded-md border border-cyan/50 text-cyan px-4 py-2 text-sm"><Download className="h-4 w-4" /> {L("Download receipt (JSON)", "রসিদ ডাউনলোড (JSON)")}</button>
          </div>
          <div className="glass rounded-2xl p-6 flex flex-col items-center justify-center gap-3">
            {qr ? <img src={qr} alt={L("QR code linking to this receipt", "এই রসিদের QR কোড")} width={180} height={180} className="rounded bg-white p-1" /> : <div className="skeleton h-[180px] w-[180px]" />}
            <p className="text-xs text-muted-foreground text-center">{L("Scan to open this receipt", "এই রসিদ খুলতে স্ক্যান করুন")}</p>
          </div>
        </div>
      </Section>
      <Section title={L("Check your file", "আপনার ফাইল যাচাই করুন")}>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
          className="block cursor-pointer border-2 border-dashed border-cyan/40 rounded-2xl p-10 text-center hover:bg-cyan/5"
        >
          <Upload className="h-8 w-8 text-cyan mx-auto" />
          <p className="mt-3">{L("Drop the file here. Its hash is computed in your browser — the file never leaves your device.", "ফাইলটি এখানে দিন। হ্যাশ আপনার ব্রাউজারেই হিসাব হয় — ফাইল আপনার ডিভাইস ছাড়ে না।")}</p>
          <input type="file" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
        </label>
        <div aria-live="polite" className="mt-4">
          {hashing && <p className="text-sm text-muted-foreground">{L("Hashing…", "হ্যাশ হচ্ছে…")}</p>}
          {!hashing && match === true && <p className="rounded-md border border-cyan/50 bg-cyan/10 p-3 text-cyan">{L("This file matches the receipt.", "এই ফাইলটি রসিদের সাথে মেলে।")}</p>}
          {!hashing && match === false && <p className="rounded-md border border-danger/50 bg-danger/10 p-3 text-danger">{L("This file does NOT match.", "এই ফাইলটি মেলে না।")}</p>}
        </div>
      </Section>
      {r.analyzed_at && (
        <Section title={L("Privacy ledger", "প্রাইভেসি লেজার")}>
          <PrivacyLedger ledger={{ consent_at: r.consent_at, analyzed_at: r.analyzed_at, media_deleted_at: r.media_deleted_at!, signed_at: r.signed_at! }} />
        </Section>
      )}
    </div>
  );
}
