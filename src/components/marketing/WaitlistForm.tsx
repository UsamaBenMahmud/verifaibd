import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Source = "extension" | "telegram" | "protect";

export function WaitlistForm({
  source,
  buttonLabel = "Notify Me",
}: {
  source: Source;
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
    try {
      const { error } = await supabase
        .from("feature_waitlist" as never)
        .insert({
          email: email.trim().toLowerCase(),
          source,
          user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : null,
        } as never);
      if (error) {
        // 23505 = duplicate (email already on this waitlist) — treat as success
        if ((error as { code?: string }).code === "23505") {
          toast.success("✅ You're already on the list! We'll email you at launch.");
        } else {
          toast.error(error.message || "Something went wrong. Please try again.");
          return;
        }
      } else {
        toast.success("✅ You're on the list! We'll email you at launch.");
      }
      setEmail("");
    } catch (err) {
      toast.error("Network error. Please try again.");
      console.error("waitlist insert failed", err);
    } finally {
      setSubmitting(false);
    }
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
