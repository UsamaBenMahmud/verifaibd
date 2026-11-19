import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { DayBars, MixBar } from "@/components/account/BarChart";
import { downloadCsv } from "@/components/account/csv";
import { adminOverview, saveSetting, searchUsers, adjustCredits, decideImpact, suspendAccount, adminUpgradePlan } from "@/lib/admin.functions";
import { PLANS, PACKS, planName } from "@/lib/billing";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Admin console | VerifAI" }, { name: "description", content: "VerifAI admin console." }, { property: "og:title", content: "Admin console | VerifAI" }, { property: "og:description", content: "VerifAI admin console." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Admin,
});

type O = Awaited<ReturnType<typeof adminOverview>>;
type U = Awaited<ReturnType<typeof searchUsers>>;
const cell = "p-2 align-top";

function Admin() {
  const ov = useServerFn(adminOverview);
  const [state, setState] = useState<"loading" | "signin" | "forbidden" | "ok">("loading");
  const [d, setD] = useState<O | null>(null);
  const load = async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return setState("signin");
    try { setD(await ov()); setState("ok"); } catch { setState("forbidden"); }
  };
  useEffect(() => { load(); }, []);
  if (state === "loading") return <Section><div className="skeleton h-32" /></Section>;
  if (state === "signin") return <Section><p>Sign in on the <Link to="/account" className="underline">Account</Link> page first.</p></Section>;
  if (state === "forbidden" || !d) return <Section><p>This page is for VerifAI admins only.</p></Section>;
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Admin console" intro="Real data only. Sections with no data are hidden." />
      <Section title="Usage (30 days)">
        <div className="grid gap-4 md:grid-cols-3">
          <Stat label="Analyses" value={String(d.total30)} />
          {d.avgMs != null && <Stat label="Avg processing time" value={`${(d.avgMs / 1000).toFixed(1)} s`} />}
          {d.costPerAnalysis != null && <Stat label="Cost per analysis (est.)" value={`$${d.costPerAnalysis.toFixed(4)}`} />}
        </div>
        {d.total30 > 0 && <div className="surface rounded-2xl p-6 mt-4 space-y-4"><DayBars days={d.days} label="Analyses per day" /><MixBar mix={d.mix} labels={{ fake: "Likely fake", real: "Likely real", uncertain: "Uncertain" }} /></div>}
        <p className="text-xs text-muted-foreground mt-3">Revenue and gross margin: hidden — no payments are connected yet (test or live). Credits moved in 30 days: {Object.entries(d.credits).map(([k, v]) => `${k} ${v}`).join(" · ") || "none"}.</p>
      </Section>
      <Settings d={d} onSaved={load} />
      <Section title="Plans and upgrades">
        <div className="grid gap-4 sm:grid-cols-2">{PLANS.map((p) => <div key={p.priceId} className="surface rounded-lg p-5"><h3 className="font-display text-xl">{planName(p.priceId)}</h3><p className="mt-2 font-mono text-2xl">৳{p.bdt}<span className="text-sm text-muted-foreground"> / month</span></p><p className="mt-2 text-sm">{p.credits} credits · USD ${p.usd.toFixed(2)} charged</p></div>)}</div>
        <p className="mt-4 text-sm text-muted-foreground">Free ৳0 · Packs: {PACKS.map((p) => `${p.credits} credits / ৳${p.bdt}`).join(" · ")} · Enterprise: contact sales</p>
        <Button asChild variant="link" className="mt-2"><Link to="/pricing">View pricing and checkout</Link></Button>
      </Section>
      <Users />
      <Impact d={d} onDone={load} />
      {d.flags.length > 0 && <Section title={`Abuse flags (${d.flags.length})`}><Table rows={d.flags.map((f) => ({ date: f.created_at.slice(0, 16), kind: f.kind, detail: f.detail ?? "" }))} /></Section>}
      {Object.keys(d.rateDays).length > 0 && <Section title="Web rate-limit events per day"><div className="surface rounded-2xl p-6"><DayBars days={d.rateDays} label="Rate-limit events" /></div></Section>}
      <Section title={`Pilot waitlist (${d.pilots.length})`}>
        <button className="btn-secondary mb-3" onClick={() => downloadCsv("verifai-pilot-leads.csv", d.pilots)}>Export CSV</button>
        <Link to="/admin/leads" className="ml-3 text-sm underline">Full leads page</Link>
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="surface rounded-2xl p-6"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 font-mono text-2xl">{value}</p></div>;
}
function Table({ rows }: { rows: Record<string, string>[] }) {
  if (!rows.length) return null;
  const keys = Object.keys(rows[0]);
  return <div className="surface rounded-2xl overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr>{keys.map((k) => <th key={k} className={cell}>{k}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border">{keys.map((k) => <td key={k} className={cell}>{r[k]}</td>)}</tr>)}</tbody></table></div>;
}

function Settings({ d, onSaved }: { d: O; onSaved: () => void }) {
  const save = useServerFn(saveSetting);
  return (
    <Section title="Credit rules, referral and cost settings">
      <p className="text-sm text-muted-foreground mb-3">Values stay DRAFT until you mark them APPROVED.</p>
      <div className="grid gap-4 md:grid-cols-3">{d.settings.filter((s) => s.key !== "pricing_rules").map((s) => <SettingCard key={s.key} s={s} onSave={async (value, status) => { try { await save({ data: { key: s.key, value, status } }); toast.success("Saved"); onSaved(); } catch { toast.error("Save failed"); } }} />)}</div>
      <details className="mt-4"><summary className="cursor-pointer text-sm">Per-file pricing rules</summary><pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(d.settings.find((s) => s.key === "pricing_rules")?.value, null, 2)}</pre></details>
    </Section>
  );
}
function SettingCard({ s, onSave }: { s: O["settings"][number]; onSave: (v: Record<string, unknown>, st: "draft" | "approved") => void }) {
  const [v, setV] = useState<Record<string, number>>(s.value as Record<string, number>);
  return (
    <div className="surface rounded-2xl p-4 space-y-2">
      <div className="flex justify-between"><p className="font-mono text-sm">{s.key}</p><span className={`text-xs font-semibold ${s.status === "approved" ? "text-real" : "text-warning"}`}>{s.status.toUpperCase()}</span></div>
      {Object.keys(v).map((k) => <label key={k} className="block text-xs">{k}<input type="number" step="any" min={0} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className="w-full rounded-lg border border-border bg-background px-2 py-1 text-sm mt-0.5" /></label>)}
      <div className="flex gap-2"><button className="btn-secondary text-xs" onClick={() => onSave(v, "draft")}>Save draft</button><button className="rounded-lg bg-primary text-primary-foreground px-3 py-1 text-xs font-semibold" onClick={() => onSave(v, "approved")}>Approve</button></div>
    </div>
  );
}

function Users() {
  const search = useServerFn(searchUsers), adjust = useServerFn(adjustCredits);
  const suspend = useServerFn(suspendAccount), upgrade = useServerFn(adminUpgradePlan);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [list, setList] = useState<U>([]);
  const [form, setForm] = useState<{ id: string; amount: string; reason: "adjustment" | "refund" | "grant"; note: string } | null>(null);
  const run = () => search({ data: { q } }).then(setList).catch(() => toast.error("Search failed"));
  useEffect(() => { run(); }, []);
  return (
    <Section title="Users and credits">
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex gap-2 mb-3"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or user id" aria-label="Search users" className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" /><button className="btn-secondary">Search</button></form>
      {list.length > 0 && <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr>{["Account", "Status", "Credits", "Checks (30d)", "Plan", "Actions"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead><tbody>{list.map((u) => <tr key={u.id} className="border-t border-border"><td className={`${cell} break-all`}>{u.email}</td><td className={cell}>{u.suspended ? "Suspended" : "Active"}</td><td className={`${cell} font-mono`}>{u.unlimited ? "Unlimited (admin)" : u.balance}</td><td className={cell}>{u.analyses30}</td><td className={cell}>{u.plan}{u.subscription && <span className="block text-xs text-muted-foreground">{u.subscription.environment}</span>}</td>
        <td className={cell}><div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setForm({ id: u.id, amount: "", reason: "grant", note: "" })}>Adjust credits</Button>
          {!u.unlimited && <Button size="sm" variant={u.suspended ? "outline" : "destructive"} disabled={busy === u.id} onClick={async () => {
            const reason = window.prompt(u.suspended ? "Reason for restoring access" : "Reason for suspension");
            if (!reason) return;
            setBusy(u.id); try { await suspend({ data: { userId: u.id, suspended: !u.suspended, reason } }); await run(); toast.success("Account status updated"); } catch (e) { toast.error(e instanceof Error ? e.message : "Update failed"); } finally { setBusy(null); }
          }}>{u.suspended ? "Restore access" : "Suspend"}</Button>}
          {u.subscription && u.plan !== "Pro" && <Button size="sm" disabled={busy === u.id} onClick={async () => {
            if (!window.confirm(`Upgrade this ${u.subscription?.environment} subscription to Pro: ৳999/month, USD $8.19, 450 credits. Paddle bills the prorated difference immediately. Confirm customer authorization before continuing.`)) return;
            const environment = u.subscription?.environment; if (environment !== "sandbox" && environment !== "live") return;
            setBusy(u.id); try { await upgrade({ data: { userId: u.id, priceId: "pro_monthly", environment } }); await run(); toast.success("Upgrade submitted to Paddle"); } catch (e) { toast.error(e instanceof Error ? e.message : "Upgrade failed"); } finally { setBusy(null); }
          }}>Upgrade to Pro</Button>}
        </div></td></tr>)}</tbody></table></div>}
      {form && (
        <form className="surface rounded-2xl p-4 mt-3 grid gap-2 md:grid-cols-4" onSubmit={async (e) => { e.preventDefault(); try { await adjust({ data: { userId: form.id, amount: Number(form.amount), reason: form.reason, note: form.note } }); toast.success("Written to ledger"); setForm(null); run(); } catch { toast.error("Enter a non-zero amount and a reason (3+ characters)"); } }}>
          <input type="number" required placeholder="+10 or -5" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-label="Amount" className="rounded-lg border border-border bg-background px-2 py-1 text-sm" />
          <select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value as "grant" })} aria-label="Type" className="rounded-lg border border-border bg-background px-2 py-1 text-sm"><option value="grant">grant</option><option value="adjustment">revoke / adjustment</option><option value="refund">refund</option></select>
          <input required minLength={3} placeholder="Reason (required)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} aria-label="Reason" className="rounded-lg border border-border bg-background px-2 py-1 text-sm" />
          <button className="rounded-lg bg-primary text-primary-foreground px-3 py-1 text-sm font-semibold">Write to ledger</button>
        </form>
      )}
    </Section>
  );
}

function Impact({ d, onDone }: { d: O; onDone: () => void }) {
  const decide = useServerFn(decideImpact);
  const [credits, setCredits] = useState<Record<string, string>>({});
  if (!d.impact.length) return null;
  return (
    <Section title={`Impact credit applications (${d.impact.length})`}>
      <button className="btn-secondary mb-3" onClick={() => downloadCsv("verifai-impact.csv", d.impact)}>Export CSV</button>
      <div className="surface rounded-2xl overflow-x-auto"><table className="w-full text-sm"><tbody>{d.impact.map((a) => (
        <tr key={a.id} className="border-t border-border"><td className={cell}>{a.created_at.slice(0, 10)}</td><td className={cell}>{a.organization}<br /><span className="text-xs text-muted-foreground">{a.org_type} · {a.email}</span></td><td className={`${cell} max-w-sm`}>{a.use_case}</td><td className={cell}>{a.expected_volume}/mo</td>
          <td className={cell}>{a.status === "pending" ? <div className="flex gap-1 items-center"><input type="number" min={1} placeholder="credits" aria-label="Credits to grant" value={credits[a.id] ?? ""} onChange={(e) => setCredits({ ...credits, [a.id]: e.target.value })} className="w-20 rounded border border-border bg-background px-1 text-sm" />
            <button className="text-xs underline text-real" onClick={() => decide({ data: { id: a.id, approve: true, credits: Number(credits[a.id] || 0) } }).then(onDone).catch((e) => toast.error(e.message))}>Approve</button>
            <button className="text-xs underline text-fake" onClick={() => decide({ data: { id: a.id, approve: false, credits: 0 } }).then(onDone)}>Reject</button></div> : `${a.status}${a.credits_granted ? ` (${a.credits_granted})` : ""}`}</td></tr>
      ))}</tbody></table></div>
    </Section>
  );
}
