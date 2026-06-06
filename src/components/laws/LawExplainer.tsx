import { useState } from "react";
import { Scale, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { explainLaw } from "@/lib/aiAssist.functions";
import { useLang, t } from "@/lib/i18n";

export function LawExplainer() {
  const { lang } = useLang();
  const ask = useServerFn(explainLaw);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string>("");

  const run = async () => {
    if (q.trim().length < 3) return toast.error(lang === "bn" ? "একটি প্রশ্ন লিখুন" : "Type a question");
    setBusy(true);
    setAnswer("");
    try {
      const res = await ask({ data: { question: q.trim() } });
      setAnswer(res.answer);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not get answer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass-strong rounded-2xl p-6 mt-10 border border-cyan/40">
      <div className="flex items-center gap-2 text-cyan">
        <Scale className="h-5 w-5" />
        <h2 className="font-display text-xl font-bold">{t("Ask the AI Law Explainer", "AI আইন ব্যাখ্যাকারক", lang)}</h2>
        <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-cyan/80 border border-cyan/40 rounded px-2 py-0.5"><Sparkles className="h-3 w-3" /> Gemini · Bangla + English</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{t("Ask in Bangla or English. Answers cite Bangladesh cyber laws.", "বাংলা বা ইংরেজিতে জিজ্ঞাসা করুন। উত্তরে বাংলাদেশের সাইবার আইন উদ্ধৃত হবে।", lang)}</p>
      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 600))}
          placeholder={lang === "bn" ? "যেমন: ডিপফেক বানানোর শাস্তি কী?" : "e.g. What is the punishment for making a deepfake?"}
          className="flex-1 rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan focus:ring-2 focus:ring-cyan/30 outline-none"
          onKeyDown={(e) => { if (e.key === "Enter") void run(); }}
        />
        <button onClick={run} disabled={busy} className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
          {busy ? "Thinking…" : t("Ask", "জিজ্ঞাসা", lang)}
        </button>
      </div>
      {answer && (
        <div className="mt-4 rounded-xl border border-cyan/30 bg-cyan/5 p-4 text-sm whitespace-pre-wrap leading-relaxed">
          {answer}
        </div>
      )}
    </section>
  );
}
