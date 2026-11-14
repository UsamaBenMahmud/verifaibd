import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";
import { getStatusHistory } from "@/lib/pilot.functions";
import { HF_SPACE_ID } from "@/lib/links";
import { ImpactStats } from "@/components/home/ImpactStats";
import { StatusAccount } from "@/components/account/StatusAccount";

export const Route = createFileRoute("/status")({
  staticData: { sitemap: true },
  head: () => pageHead("Status | VerifAI", "Live model health, 30-day uptime from stored checks and the current model version with changelog.", "/status"),
  loader: () => getStatusHistory(),
  component: Status,
});

const CHANGELOG = [
  { v: "aahsann/verifai-deepfake-detector", en: "Current Space: distilled EfficientNet-B2 student, JSON output with fake/real probabilities.", bn: "বর্তমান Space: ডিস্টিলড EfficientNet-B2 স্টুডেন্ট, fake/real সম্ভাবনাসহ JSON আউটপুট।" },
  { v: "aahsann/4-teachers-fuse-deepfake-detector", en: "Earlier Space: four-teacher fusion demo (retired).", bn: "আগের Space: চার-শিক্ষক ফিউশন ডেমো (অবসরপ্রাপ্ত)।" },
];

function Status() {
  const h = Route.useLoaderData();
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [live, setLive] = useState<string>("checking");
  useEffect(() => { fetch("/api/hf-status").then((r) => r.json()).then((j) => setLive(j.status)).catch(() => setLive("offline")); }, []);
  const color = live === "online" ? "text-real" : live === "waking" ? "text-warning" : live === "checking" ? "text-muted-foreground" : "text-fake";
  return (
    <div>
      <PageHeader eyebrow={L("Status", "স্ট্যাটাস")} title={L("Model status", "মডেলের অবস্থা")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="surface rounded-2xl p-6"><p className="text-sm text-muted-foreground">{L("Right now", "এই মুহূর্তে")}</p><p className={`mt-1 font-mono text-2xl capitalize ${color}`}>{live}</p></div>
          <div className="surface rounded-2xl p-6"><p className="text-sm text-muted-foreground">{L("Uptime, last 30 days", "আপটাইম, গত ৩০ দিন")}</p>
            <p className="mt-1 font-mono text-2xl">{h.uptime30 == null ? "—" : `${h.uptime30}%`}</p>
            <p className="text-xs text-muted-foreground mt-1">{h.total} {L("hourly checks", "ঘণ্টাভিত্তিক যাচাই")}{h.firstAt ? ` · ${L("since", "থেকে")} ${h.firstAt.slice(0, 10)}` : ` · ${L("collecting data", "ডেটা জমা হচ্ছে")}`}</p></div>
          <div className="surface rounded-2xl p-6"><p className="text-sm text-muted-foreground">{L("Model version", "মডেল সংস্করণ")}</p><p className="mt-1 font-mono text-sm break-all">{HF_SPACE_ID}</p>
            {h.medianLatency != null && <p className="text-xs text-muted-foreground mt-1">{L("Median ping", "মধ্যম পিং")}: {h.medianLatency} ms</p>}</div>
        </div>
        <div className="surface rounded-2xl p-6 mt-4">
          <p className="text-sm text-muted-foreground mb-3">{L("Daily uptime (grey = no data yet)", "দৈনিক আপটাইম (ধূসর = এখনো ডেটা নেই)")}</p>
          <div className="flex gap-1 items-end h-12" role="img" aria-label="30-day uptime bars">
            {h.days.map((d) => <div key={d.day} title={`${d.day}: ${d.uptime ?? "no data"}${d.uptime != null ? "%" : ""}`} className={`flex-1 rounded-sm h-full ${d.uptime == null ? "bg-muted" : d.uptime >= 99 ? "bg-real" : d.uptime >= 90 ? "bg-warning" : "bg-fake"}`} />)}
          </div>
        </div>
      </Section>
      <Section title={L("Changelog", "পরিবর্তনের তালিকা")}>
        <ul className="space-y-3">{CHANGELOG.map((c) => <li key={c.v} className="surface rounded-xl p-4"><p className="font-mono text-sm">{c.v}</p><p className="text-sm text-muted-foreground mt-1">{L(c.en, c.bn)}</p></li>)}</ul>
      </Section>
      <ImpactStats title={L("Real usage", "প্রকৃত ব্যবহার")} />
      <StatusAccount />
    </div>
  );
}
