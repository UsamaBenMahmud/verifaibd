import { useEffect, useState } from "react";
import { Plus, Trash2, Save, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { TeamMember } from "@/lib/docsConfig";

export function TeamTab() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("team_members").select("*").order("sort_order", { ascending: true });
    setMembers((data ?? []) as TeamMember[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const addMember = async () => {
    const { data, error } = await supabase.from("team_members").insert({
      full_name: "New Member", role: "Role", sort_order: members.length, is_active: true, social_links: {},
    }).select().single();
    if (error) return toast.error(error.message);
    setMembers([...members, data as TeamMember]);
  };

  const update = (id: string, patch: Partial<TeamMember>) => {
    setMembers(members.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const save = async (m: TeamMember) => {
    const { error } = await supabase.from("team_members").update({
      full_name: m.full_name, role: m.role, email: m.email, avatar_url: m.avatar_url,
      bio: m.bio, sort_order: m.sort_order, is_active: m.is_active,
      updated_at: new Date().toISOString(),
    }).eq("id", m.id);
    if (error) toast.error(error.message); else toast.success(`Saved ${m.full_name}`);
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this team member?")) return;
    const { error } = await supabase.from("team_members").delete().eq("id", id);
    if (error) return toast.error(error.message);
    setMembers(members.filter((m) => m.id !== id));
  };

  const uploadAvatar = async (m: TeamMember, file: File) => {
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `team/${m.id}.${ext}`;
    const { error: upErr } = await supabase.storage.from("team-avatars").upload(path, file, { upsert: true, cacheControl: "3600" });
    if (upErr) return toast.error(upErr.message);
    const { data } = supabase.storage.from("team-avatars").getPublicUrl(path);
    const url = `${data.publicUrl}?t=${Date.now()}`;
    update(m.id, { avatar_url: url });
    await supabase.from("team_members").update({ avatar_url: url }).eq("id", m.id);
    toast.success("Avatar uploaded");
  };

  if (loading) return <div className="text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Team</h2>
          <p className="text-sm text-muted-foreground mt-1">Shown on the <code className="text-cyan">/docs</code> Team section.</p>
        </div>
        <button onClick={addMember} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan text-black font-medium hover:bg-cyan/90">
          <Plus className="h-4 w-4" /> Add member
        </button>
      </header>

      <div className="space-y-4">
        {members.map((m) => (
          <div key={m.id} className="glass rounded-xl p-5 grid md:grid-cols-[120px_1fr_auto] gap-4 items-start">
            <div className="flex flex-col items-center gap-2">
              {m.avatar_url ? (
                <img src={m.avatar_url} alt={m.full_name} className="w-24 h-24 rounded-full object-cover border-2 border-cyan/30" />
              ) : (
                <div className="w-24 h-24 rounded-full bg-cyan/10 border-2 border-cyan/30 flex items-center justify-center text-cyan font-bold text-xl">
                  {m.full_name.charAt(0).toUpperCase()}
                </div>
              )}
              <label className="text-xs text-cyan cursor-pointer hover:underline inline-flex items-center gap-1">
                <Upload className="h-3 w-3" /> Upload
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && uploadAvatar(m, e.target.files[0])} />
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Full name" value={m.full_name} onChange={(v) => update(m.id, { full_name: v })} />
              <Field label="Role" value={m.role} onChange={(v) => update(m.id, { role: v })} />
              <Field label="Email" value={m.email ?? ""} onChange={(v) => update(m.id, { email: v })} />
              <Field label="Sort order" value={String(m.sort_order)} onChange={(v) => update(m.id, { sort_order: Number(v) || 0 })} />
              <div className="sm:col-span-2">
                <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">Bio</label>
                <textarea value={m.bio ?? ""} onChange={(e) => update(m.id, { bio: e.target.value })} rows={2}
                  className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)]" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={m.is_active} onChange={(e) => update(m.id, { is_active: e.target.checked })} className="accent-cyan" />
                Active (visible on /docs)
              </label>
            </div>

            <div className="flex md:flex-col gap-2">
              <button onClick={() => save(m)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan/15 text-cyan border border-cyan/30 hover:bg-cyan/25 text-sm">
                <Save className="h-3.5 w-3.5" /> Save
              </button>
              <button onClick={() => remove(m.id)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 text-sm">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        ))}
        {members.length === 0 && <div className="text-center py-8 text-muted-foreground">No team members yet. Click "Add member" to start.</div>}
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs uppercase tracking-widest text-muted-foreground mb-1">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)]" />
    </div>
  );
}
