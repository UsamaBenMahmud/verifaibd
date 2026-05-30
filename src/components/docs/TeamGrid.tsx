import { Mail } from "lucide-react";
import type { TeamMember } from "@/lib/docsConfig";
import { initialsOf } from "@/lib/docsConfig";

export function TeamGrid({ members }: { members: TeamMember[] }) {
  if (members.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No team members published yet. Admins can add them from <span className="text-cyan">Admin → Team</span>.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {members.map((m) => (
        <article key={m.id} className="glass rounded-xl p-5 flex flex-col items-center text-center hover:border-cyan/40 transition">
          <Avatar name={m.full_name} url={m.avatar_url} />
          <h3 className="mt-4 font-display text-lg font-semibold">{m.full_name}</h3>
          <p className="text-sm text-cyan mt-0.5">{m.role}</p>
          {m.bio && <p className="text-xs text-muted-foreground mt-2 line-clamp-3">{m.bio}</p>}
          {m.email && (
            <a href={`mailto:${m.email}`} className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-cyan transition">
              <Mail className="h-3 w-3" /> {m.email}
            </a>
          )}
        </article>
      ))}
    </div>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-cyan/30 ring-2 ring-cyan/10">
        <img src={url} alt={name} className="w-full h-full object-cover" loading="lazy" />
      </div>
    );
  }
  return (
    <div className="w-24 h-24 rounded-full border-2 border-cyan/30 ring-2 ring-cyan/10 bg-gradient-to-br from-cyan/30 to-purple-500/30 flex items-center justify-center font-display text-2xl font-bold text-cyan">
      {initialsOf(name) || "?"}
    </div>
  );
}
