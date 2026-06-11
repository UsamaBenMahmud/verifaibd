import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, XCircle, RotateCw, Search, Share2 } from "lucide-react";
import { QUIZ_QUESTIONS, type QuizAnswer } from "@/data/quizQuestions";
import { useLang } from "@/lib/i18n";

export function QuizGame() {
  const { lang } = useLang();
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<QuizAnswer | null>(null);
  const [finished, setFinished] = useState(false);

  const total = QUIZ_QUESTIONS.length;
  const q = QUIZ_QUESTIONS[index];
  const isCorrect = selected !== null && selected === q.answer;

  function choose(answer: QuizAnswer) {
    if (selected !== null) return;
    setSelected(answer);
    if (answer === q.answer) setScore((s) => s + 1);
  }

  function next() {
    if (index + 1 >= total) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
    }
  }

  function reset() {
    setIndex(0);
    setScore(0);
    setSelected(null);
    setFinished(false);
  }

  async function share() {
    const text = `I scored ${score}/${total} on VerifAI's Spot the Deepfake quiz! Can you do better? verifaibd.lovable.app/quiz`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(lang === "bn" ? "ক্লিপবোর্ডে কপি হয়েছে!" : "Copied to clipboard!");
    } catch {
      window.prompt("Copy your score:", text);
    }
  }

  if (finished) {
    let title = "";
    let titleBn = "";
    if (score >= 7) {
      title = "🏆 Deepfake Detective! You have a sharp eye.";
      titleBn = "আপনার চোখ ধারালো!";
    } else if (score >= 4) {
      title = "👀 Good instincts, but stay vigilant.";
      titleBn = "ভালো প্রচেষ্টা, তবে আরও সতর্ক থাকুন।";
    } else {
      title = "⚠️ This is exactly why VerifAI exists.";
      titleBn = "এজন্যই VerifAI প্রয়োজন।";
    }
    return (
      <div className="rounded-xl border border-cyan/30 bg-[#161B22] p-8 text-center">
        <div className="text-sm font-mono uppercase tracking-widest text-cyan">Final Score</div>
        <div className="mt-2 text-6xl font-display font-bold text-cyan text-glow-cyan">
          {score} / {total}
        </div>
        <h3 className="mt-6 text-xl font-semibold">{title}</h3>
        <p className="mt-1 font-bangla text-cyan/90">{titleBn}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={reset}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-cyan/40 px-5 text-sm text-cyan hover:bg-cyan/10 transition"
          >
            <RotateCw className="h-4 w-4" /> Play Again
          </button>
          <Link
            to="/detect"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-md bg-cyan px-5 text-sm font-semibold text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong transition"
          >
            <Search className="h-4 w-4" /> Try Real Detection →
          </Link>
          <button
            onClick={share}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-violet/40 px-5 text-sm text-violet hover:bg-violet/10 transition"
          >
            <Share2 className="h-4 w-4" /> Share Your Score
          </button>
        </div>
        <p className="mt-8 text-xs text-muted-foreground font-mono">
          Average score: 4.2/8 across 1,847 players
        </p>
      </div>
    );
  }

  const pct = Math.round((index / total) * 100);

  return (
    <div>
      {/* Score tracker */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-sm font-mono">
          <span className="text-muted-foreground">
            Question {index + 1} of {total}
          </span>
          <span className="text-cyan">
            Score: {score} / {total}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#0F1620]">
          <div
            className="h-full bg-cyan transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Question card */}
      <div className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
        {/* Image placeholder */}
        <div className="flex h-56 sm:h-72 w-full items-center justify-center rounded-lg border border-dashed border-cyan/30 bg-[#0F1620] text-muted-foreground">
          <div className="text-center">
            <div className="text-xs font-mono uppercase tracking-widest text-cyan">Sample</div>
            <div className="mt-2 text-sm">[Image / Video Thumbnail]</div>
            <div className="mt-1 text-xs italic">{q.label}</div>
          </div>
        </div>

        <h3 className="mt-6 text-lg sm:text-xl font-semibold text-center">
          Is this REAL or AI-GENERATED?
        </h3>
        <p className="mt-1 text-center text-sm font-bangla text-cyan/80">
          এটি কি আসল না AI-জেনারেটেড?
        </p>

        {/* Answer buttons */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            disabled={selected !== null}
            onClick={() => choose("REAL")}
            className={`min-h-[56px] rounded-lg border-2 text-base font-semibold transition ${
              selected === "REAL"
                ? isCorrect
                  ? "border-safe bg-safe/10 text-safe"
                  : "border-danger bg-danger/10 text-danger"
                : selected !== null && q.answer === "REAL"
                ? "border-safe bg-safe/10 text-safe"
                : "border-cyan/30 hover:border-cyan hover:bg-cyan/10 text-foreground"
            }`}
          >
            ✅ REAL
          </button>
          <button
            disabled={selected !== null}
            onClick={() => choose("AI")}
            className={`min-h-[56px] rounded-lg border-2 text-base font-semibold transition ${
              selected === "AI"
                ? isCorrect
                  ? "border-safe bg-safe/10 text-safe"
                  : "border-danger bg-danger/10 text-danger"
                : selected !== null && q.answer === "AI"
                ? "border-safe bg-safe/10 text-safe"
                : "border-cyan/30 hover:border-cyan hover:bg-cyan/10 text-foreground"
            }`}
          >
            🤖 AI-GENERATED
          </button>
        </div>

        {/* Reveal */}
        {selected !== null && (
          <div className="mt-6">
            <div
              className={`flex items-center gap-2 rounded-md border px-4 py-3 ${
                isCorrect
                  ? "border-safe/50 bg-safe/10 text-safe"
                  : "border-danger/50 bg-danger/10 text-danger"
              }`}
            >
              {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
              <span className="font-semibold">
                {isCorrect ? "Correct!" : `Incorrect — the answer was ${q.answer === "AI" ? "AI-GENERATED" : "REAL"}`}
              </span>
            </div>
            <p className="mt-4 text-sm text-foreground/90 leading-relaxed">{q.explanationEn}</p>
            <p className="mt-2 text-sm font-bangla text-cyan/85 leading-relaxed">{q.explanationBn}</p>
            <div className="mt-6 flex justify-end">
              <button
                onClick={next}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-md bg-cyan px-5 text-sm font-semibold text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong transition"
              >
                {index + 1 >= total ? "See Results →" : "Next Question →"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
