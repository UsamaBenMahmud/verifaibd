import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Bell } from "lucide-react";

export function WaitlistForm({
  source: _source,
  buttonLabel = "Notify Me",
}: {
  source: "extension" | "telegram" | "protect";
  buttonLabel?: string;
}) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      toast.error("Please enter a valid email");
      return;
    }
    setSubmitting(true);
    // Client-only for now — no backend write.
    await new Promise((r) => setTimeout(r, 400));
    toast.success("✅ You're on the list! We'll email you at launch.");
    setEmail("");
    setSubmitting(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        className="flex-1 min-h-[48px] rounded-md border border-cyan/30 bg-[#0F1620] px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-cyan"
      />
      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-cyan px-5 text-sm font-semibold text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong transition disabled:opacity-60"
      >
        <Bell className="h-4 w-4" />
        {submitting ? "Joining..." : buttonLabel}
      </button>
    </form>
  );
}
