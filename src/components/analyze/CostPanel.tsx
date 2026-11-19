import { Link } from "@tanstack/react-router";
import { useLang, t } from "@/lib/i18n";
import { quote, aspectLabel, type PricingRules } from "@/lib/pricingEngine";
import type { MediaMeta } from "@/lib/analyzeClient";

export function estimateFor(rules: PricingRules | null, meta: MediaMeta | null) {
  if (!rules || !meta) return null;
  return meta.kind === "image"
    ? quote(rules, { kind: "image", width: meta.width, height: meta.height, bytes: meta.bytes })
    : quote(rules, { kind: "video", width: meta.width, height: meta.height, seconds: meta.seconds ?? 30, bytes: meta.bytes });
}

export function CostPanel({ meta, rules, balance, signedIn, serverCost }: { meta: MediaMeta; rules: PricingRules | null; balance: number | null; signedIn: boolean; serverCost: number | null }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const q = estimateFor(rules, meta);
  const cost = serverCost ?? (q?.ok ? q.credits : null);
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3 py-1 border-b border-border last:border-0"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono text-right truncate">{v}</dd></div>;
  return (
    <div className="mt-4 rounded-xl border border-border p-4 text-sm text-left" aria-live="polite">
      <dl>
        {row(L("File", "ফাইল"), meta.name)}
        {row(L("Type", "ধরন"), meta.type || "—")}
        {row(L("Size", "আকার"), `${(meta.bytes / 1048576).toFixed(2)} MB`)}
        {row(L("Resolution", "রেজোলিউশন"), meta.width ? `${meta.width} × ${meta.height}` : "—")}
        {meta.kind === "video" ? row(L("Duration", "দৈর্ঘ্য"), meta.seconds ? `${meta.seconds.toFixed(1)} s` : "—") : row(L("Aspect ratio", "অনুপাত"), meta.width ? aspectLabel(meta.width, meta.height) : "—")}
        {row(L("Credits required", "প্রয়োজনীয় ক্রেডিট"), cost ?? "—")}
        {signedIn && balance !== null && <>
          {row(L("Available credits", "উপলব্ধ ক্রেডিট"), balance >= 999999 ? L("Unlimited (admin)", "আনলিমিটেড (অ্যাডমিন)") : balance)}
          {cost !== null && balance < 999999 && row(L("Balance after", "পরে ব্যালান্স"), Math.max(0, balance - cost))}
        </>}
      </dl>
      {q && !q.ok && <p className={`mt-2 ${q.error === "BAD_MEDIA" ? "text-muted-foreground" : "text-fake"}`}>{q.error === "EXTREME_ASPECT" ? L("This aspect ratio is too extreme to analyze reliably.", "এই অনুপাত নির্ভরযোগ্যভাবে বিশ্লেষণ করা যায় না।") : q.error === "UNSUPPORTED_RESOLUTION" ? L(`Videos above ${rules?.video_max_height}p are not supported yet.`, `${rules?.video_max_height}p-এর বেশি ভিডিও এখনো সমর্থিত নয়।`) : L("We’ll detect the video dimensions automatically during analysis.", "বিশ্লেষণের সময় ভিডিওর মাত্রা স্বয়ংক্রিয়ভাবে শনাক্ত করা হবে।")}</p>}
      {serverCost !== null && <p className="mt-2 text-warning">{L(`The server measured this file at ${serverCost} credits. Press Verify again to confirm.`, `সার্ভার এই ফাইলের মূল্য ${serverCost} ক্রেডিট নির্ধারণ করেছে। নিশ্চিত করতে আবার যাচাই চাপুন।`)}</p>}
      {signedIn && balance !== null && cost !== null && balance < cost && (
        <div className="mt-3">
          <p className="text-fake">{L(`Insufficient credits. You need ${cost} credits but currently have ${balance}.`, `পর্যাপ্ত ক্রেডিট নেই। আপনার ${cost} ক্রেডিট দরকার, আছে ${balance}।`)}</p>
          <div className="mt-2 flex gap-2 flex-wrap"><Link to="/pricing" hash="packs" className="btn-secondary text-xs">{L("Buy Credits", "ক্রেডিট কিনুন")}</Link><Link to="/pricing" className="btn-secondary text-xs">{L("Upgrade Plan", "প্ল্যান আপগ্রেড")}</Link></div>
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{L("Estimate. The server re-measures the file and asks before charging more.", "এটি অনুমান। সার্ভার আবার মাপে এবং বেশি নিতে হলে আগে জিজ্ঞেস করে।")}</p>
    </div>
  );
}

export function LoginPrompt({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <LoginPromptInner onClose={onClose} /> : null;
}

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { SignIn } from "@/components/SignIn";
function LoginPromptInner({ onClose }: { onClose: () => void }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{L("Sign in or create an account", "সাইন ইন করুন বা অ্যাকাউন্ট খুলুন")}</DialogTitle>
          <DialogDescription>{L("Every analysis requires an account, including the sample clip. New eligible accounts receive 10 credits after email confirmation.", "নমুনা ক্লিপসহ প্রতিটি বিশ্লেষণে অ্যাকাউন্ট প্রয়োজন। ইমেইল নিশ্চিত করার পর যোগ্য নতুন অ্যাকাউন্টে ১০টি ক্রেডিট যোগ হয়।")}</DialogDescription>
        </DialogHeader>
        <SignIn redirect="/" compact />
      </DialogContent>
    </Dialog>
  );
}
