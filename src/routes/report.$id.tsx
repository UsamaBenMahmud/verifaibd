import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { getReceipt } from "@/lib/trust.functions";
import { ReportView, type ReceiptRow } from "@/components/report/ReportView";
import { useLang, t } from "@/lib/i18n";

export const Route = createFileRoute("/report/$id")({
  staticData: { sitemap: false },
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const r = await getReceipt({ data: { id: params.id } });
    if (!r) throw notFound();
    return r as unknown as ReceiptRow;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `Report ${loaderData.id.slice(0, 8)} | VerifAI` : "Report | VerifAI" },
      { name: "description", content: "A VerifAI forensic report with a signed authenticity receipt you can verify in your browser." },
      { property: "og:title", content: "VerifAI forensic report" },
      { property: "og:description", content: "Automated deepfake estimate with a tamper-evident Ed25519 receipt." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  notFoundComponent: NotFound,
  component: ReportPage,
});

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-2xl">Report not found</h1>
      <p className="mt-2 text-muted-foreground">It may have been deleted by its owner.</p>
      <Link to="/analyze" className="btn-primary mt-6">Analyze a video</Link>
    </div>
  );
}

function ReportPage() {
  const r = Route.useLoaderData();
  const { lang } = useLang();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <p className="text-xs uppercase tracking-widest text-highlight">{t("Forensic report", "ফরেনসিক রিপোর্ট", lang)}</p>
      <h1 className="mt-1 font-display text-3xl font-bold">#{r.id.slice(0, 8)}</h1>
      <p className="text-sm text-muted-foreground">{new Date(r.created_at).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")}</p>
      <div className="mt-6"><ReportView receipt={r} /></div>
    </div>
  );
}
