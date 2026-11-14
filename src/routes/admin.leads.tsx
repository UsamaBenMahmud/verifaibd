import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { listLeads, setReviewStatus } from "@/lib/pilot.functions";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/admin/leads")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [...pageHead("Pilot leads | VerifAI Admin", "Private pilot lead and human review management for VerifAI administrators.", "/admin/leads").meta, { name: "robots", content: "noindex" }] }),
  component: Leads,
});

type Data = Awaited<ReturnType<typeof listLeads>>;

function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [keys.join(","), ...rows.map((r) => keys.map((k) => q(r[k])).join(","))].join("\n");
}
function download(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click();
}

function Leads() {
  const fetchLeads = useServerFn(listLeads);
  const update = useServerFn(setReviewStatus);
  const [state, setState] = useState<"loading" | "signin" | "forbidden" | "ok">("loading");
  const [d, setD] = useState<Data | null>(null);
  const load = async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return setState("signin");
    try { setD(await fetchLeads()); setState("ok"); } catch { setState("forbidden"); }
  };
  useEffect(() => { load(); }, []);

  if (state === "loading") return <Section><div className="skeleton h-32" /></Section>;
  if (state === "signin") return <Section><p>Sign in first on the <Link to="/developers" className="underline">Developers</Link> page, then come back.</p></Section>;
  if (state === "forbidden" || !d) return <Section><p>This page is for VerifAI admins only.</p></Section>;
  const cell = "p-3 align-top";
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Pilot leads & review requests" />
      <Section title={`Pilot leads (${d.pilots.length})`}>
        <button className="btn-secondary mb-3" onClick={() => download("verifai-pilot-leads.csv", csv(d.pilots))}>Export CSV</button>
        <div className="surface rounded-2xl overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr>{["Date", "Name", "Org", "Type", "Email", "Use case"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{d.pilots.map((p) => <tr key={p.id} className="border-t border-border"><td className={cell}>{p.created_at.slice(0, 10)}</td><td className={cell}>{p.name}</td><td className={cell}>{p.organization}</td><td className={cell}>{p.org_type ?? "—"}</td><td className={cell}>{p.email}</td><td className={`${cell} max-w-md`}>{p.use_case}</td></tr>)}</tbody>
        </table></div>
      </Section>
      <Section title={`Human review requests (${d.reviews.length})`}>
        <button className="btn-secondary mb-3" onClick={() => download("verifai-review-requests.csv", csv(d.reviews))}>Export CSV</button>
        <div className="surface rounded-2xl overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-muted-foreground"><tr>{["Date", "Report", "Email", "Status"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
          <tbody>{d.reviews.map((r) => <tr key={r.id} className="border-t border-border"><td className={cell}>{r.created_at.slice(0, 16).replace("T", " ")}</td>
            <td className={cell}><Link to="/report/$id" params={{ id: r.receipt_id }} className="underline font-mono">{r.receipt_id.slice(0, 8)}</Link></td>
            <td className={cell}>{r.email ?? "—"}</td>
            <td className={cell}><select className="rounded-lg border border-border bg-background px-2 py-1" value={r.status} onChange={async (e) => { await update({ data: { id: r.id, status: e.target.value as "open" } }); load(); }}>
              <option value="open">open</option><option value="in_review">in_review</option><option value="closed">closed</option></select></td></tr>)}</tbody>
        </table></div>
      </Section>
    </div>
  );
}
