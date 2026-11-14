import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listTeams, createTeam, inviteMember, fundTeam, grantToMember } from "@/lib/teams.functions";
import { openCheckout } from "@/lib/paddle";
import { PACK_PRICE_ID, canManageTeam } from "@/lib/billing";
import { useLang, t } from "@/lib/i18n";

type T = Awaited<ReturnType<typeof listTeams>>[number];

export function Teams({ userId, email, onChange }: { userId: string; email: string; onChange?: () => void }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const list = useServerFn(listTeams), create = useServerFn(createTeam);
  const [teams, setTeams] = useState<T[] | null>(null);
  const [name, setName] = useState("");
  const load = () => list().then(setTeams).catch(() => setTeams([]));
  useEffect(() => { load(); }, []);
  const run = async (p: Promise<unknown>, ok: string) => { try { await p; toast.success(ok); load(); onChange?.(); } catch (e) { toast.error(e instanceof Error ? e.message : "Error"); } };
  return (
    <div className="surface rounded-2xl p-6">
      <h2 className="font-display text-xl font-semibold">{L("Team accounts", "টিম অ্যাকাউন্ট")}</h2>
      <p className="text-sm text-muted-foreground mt-1">{L("A shared credit pool for your organization. Owners and admins grant credits to members; every grant needs a reason and is saved.", "প্রতিষ্ঠানের জন্য শেয়ার্ড ক্রেডিট পুল। মালিক ও অ্যাডমিন সদস্যদের ক্রেডিট দেন; প্রতিটি অনুদানে কারণ লাগে ও সংরক্ষিত হয়।")}</p>
      {!teams ? <div className="skeleton h-16 mt-4" /> : <div className="mt-4 space-y-6">{teams.map((tm) => <TeamCard key={tm.team!.id} tm={tm} L={L} run={run} userId={userId} email={email} />)}</div>}
      <form className="mt-5 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(create({ data: { name } }), L("Team created", "টিম তৈরি হয়েছে")).then(() => setName("")); }}>
        <label className="sr-only" htmlFor="team-name">{L("Team name", "টিমের নাম")}</label>
        <input id="team-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required placeholder={L("New team name", "নতুন টিমের নাম")} className="rounded-xl border border-border bg-background px-3 py-2 text-sm flex-1 min-w-[12rem]" />
        <button className="btn-secondary">{L("Create team", "টিম তৈরি")}</button>
      </form>
    </div>
  );
}

function TeamCard({ tm, L, run, userId, email }: { tm: T; L: (a: string, b: string) => string; run: (p: Promise<unknown>, ok: string) => Promise<void>; userId: string; email: string }) {
  const invite = useServerFn(inviteMember), fund = useServerFn(fundTeam), grant = useServerFn(grantToMember);
  const [inv, setInv] = useState(""); const [role, setRole] = useState<"member" | "admin">("member");
  const [amt, setAmt] = useState(10); const [who, setWho] = useState(""); const [why, setWhy] = useState("");
  const manage = canManageTeam(tm.role);
  const id = tm.team!.id;
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex justify-between flex-wrap gap-2"><h3 className="font-semibold">{tm.team!.name} <span className="text-xs text-muted-foreground">· {tm.role}</span></h3><span className="font-mono">{tm.balance} {L("credits in pool", "ক্রেডিট পুলে")}</span></div>
      {manage && <>
        <ul className="mt-3 text-sm space-y-1">{tm.members.map((m) => <li key={m.id} className="flex justify-between gap-2"><span>{m.email} · {m.role}{!m.user_id && ` · ${L("invited", "আমন্ত্রিত")}`}</span><span className="text-muted-foreground font-mono">{m.user_id ? `${tm.granted[m.user_id] ?? 0} ${L("granted", "প্রদত্ত")}` : ""}</span></li>)}</ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => run(fund({ data: { teamId: id, amount: amt } }), L("Moved to team pool", "টিম পুলে সরানো হয়েছে"))}>{L(`Move ${amt} of my credits to pool`, `আমার ${amt} ক্রেডিট পুলে দিন`)}</button>
          <button className="btn-secondary" onClick={() => openCheckout({ priceId: PACK_PRICE_ID, email, userId, teamId: id }).catch(() => null)}>{L("Buy credits for team", "টিমের জন্য ক্রেডিট কিনুন")}</button>
        </div>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(invite({ data: { teamId: id, email: inv, role } }), L("Invite saved. They join when they sign in with that email.", "আমন্ত্রণ সংরক্ষিত। ওই ইমেইলে সাইন ইন করলে যোগ দেবেন।")).then(() => setInv("")); }}>
          <input aria-label={L("Member email", "সদস্যের ইমেইল")} type="email" required value={inv} onChange={(e) => setInv(e.target.value)} placeholder="name@org.org" className="rounded-xl border border-border bg-background px-3 py-2 text-sm flex-1 min-w-[12rem]" />
          <select aria-label={L("Role", "ভূমিকা")} value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")} className="rounded-xl border border-border bg-background px-3 py-2 text-sm"><option value="member">member</option><option value="admin">admin</option></select>
          <button className="btn-secondary">{L("Invite", "আমন্ত্রণ")}</button>
        </form>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(grant({ data: { teamId: id, memberUserId: who, amount: amt, reason: why } }), L("Credits granted", "ক্রেডিট দেওয়া হয়েছে")).then(() => setWhy("")); }}>
          <select aria-label={L("Member", "সদস্য")} required value={who} onChange={(e) => setWho(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm"><option value="">{L("Choose member", "সদস্য বাছুন")}</option>{tm.members.filter((m) => m.user_id).map((m) => <option key={m.id} value={m.user_id!}>{m.email}</option>)}</select>
          <input aria-label={L("Amount", "পরিমাণ")} type="number" min={1} value={amt} onChange={(e) => setAmt(Math.max(1, Number(e.target.value) || 1))} className="rounded-xl border border-border bg-background px-3 py-2 text-sm w-24" />
          <input aria-label={L("Reason", "কারণ")} required minLength={3} maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={L("Reason (required)", "কারণ (আবশ্যক)")} className="rounded-xl border border-border bg-background px-3 py-2 text-sm flex-1 min-w-[10rem]" />
          <button className="btn-primary">{L("Grant", "প্রদান")}</button>
        </form>
      </>}
    </div>
  );
}
