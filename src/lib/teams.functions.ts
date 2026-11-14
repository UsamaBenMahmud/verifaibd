import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageTeam, type TeamRole } from "@/lib/billing";

async function db() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }
async function myRole(teamId: string, userId: string): Promise<TeamRole | null> {
  const { data } = await (await db()).from("org_members").select("role").eq("team_id", teamId).eq("user_id", userId).maybeSingle();
  return (data?.role as TeamRole) ?? null;
}
function friendly(e: { message?: string } | null) {
  if (!e) return;
  if (e.message?.includes("INSUFFICIENT_TEAM_CREDITS")) throw new Error("The team pool does not have enough credits.");
  if (e.message?.includes("INSUFFICIENT_CREDITS")) throw new Error("You do not have enough credits.");
  throw new Error("Could not complete the request.");
}

export const listTeams = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const a = await db();
  const email = String(context.claims.email ?? "").toLowerCase();
  if (email) await a.from("org_members").update({ user_id: context.userId }).eq("email", email).is("user_id", null);
  const { data: mine } = await a.from("org_members").select("team_id,role").eq("user_id", context.userId);
  const out = [];
  for (const m of mine ?? []) {
    const [{ data: team }, { data: bal }, { data: members }, { data: ledger }] = await Promise.all([
      a.from("org_teams").select("id,name,owner_id,created_at").eq("id", m.team_id).single(),
      a.rpc("org_balance", { _team: m.team_id }),
      a.from("org_members").select("id,user_id,email,role").eq("team_id", m.team_id).order("created_at"),
      a.from("org_ledger").select("delta,reason,note,member_id,created_at").eq("team_id", m.team_id).order("created_at", { ascending: false }).limit(50),
    ]);
    const manage = canManageTeam(m.role as TeamRole);
    const usage: Record<string, number> = {};
    if (manage) for (const l of ledger ?? []) if (l.reason === "member_grant" && l.member_id) usage[l.member_id] = (usage[l.member_id] ?? 0) - l.delta;
    out.push({ team, role: m.role as TeamRole, balance: (bal as number) ?? 0, members: manage ? members ?? [] : (members ?? []).filter((x) => x.user_id === context.userId), ledger: manage ? ledger ?? [] : [], granted: usage });
  }
  return out;
});

export const createTeam = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ name: z.string().trim().min(2).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const a = await db();
    const { data: t, error } = await a.from("org_teams").insert({ name: data.name, owner_id: context.userId }).select("id").single();
    friendly(error);
    await a.from("org_members").insert({ team_id: t!.id, user_id: context.userId, email: String(context.claims.email ?? "").toLowerCase() || context.userId, role: "owner" });
    return { id: t!.id };
  });

export const inviteMember = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ teamId: z.string().uuid(), email: z.string().trim().toLowerCase().email().max(255), role: z.enum(["admin", "member"]) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!canManageTeam(await myRole(data.teamId, context.userId))) throw new Error("Only owners and admins can invite.");
    const { error } = await (await db()).from("org_members").upsert({ team_id: data.teamId, email: data.email, role: data.role }, { onConflict: "team_id,email" });
    friendly(error); return { ok: true };
  });

export const fundTeam = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ teamId: z.string().uuid(), amount: z.number().int().min(1).max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await myRole(data.teamId, context.userId))) throw new Error("Not a team member.");
    const { error } = await (await db()).rpc("org_fund", { _team: data.teamId, _user: context.userId, _amount: data.amount, _key: `fund:${crypto.randomUUID()}` });
    friendly(error); return { ok: true };
  });

export const grantToMember = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ teamId: z.string().uuid(), memberUserId: z.string().uuid(), amount: z.number().int().min(1).max(100000), reason: z.string().trim().min(3).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!canManageTeam(await myRole(data.teamId, context.userId))) throw new Error("Only owners and admins can grant credits.");
    if (!(await myRole(data.teamId, data.memberUserId))) throw new Error("That person is not in this team.");
    const { error } = await (await db()).rpc("org_grant", { _team: data.teamId, _actor: context.userId, _member: data.memberUserId, _amount: data.amount, _note: data.reason, _key: `tgrant:${crypto.randomUUID()}` });
    friendly(error); return { ok: true };
  });
