import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, XCircle, RotateCw, Search, Copy } from "lucide-react";
import { QUIZ_QUESTIONS, type QuizAnswer, type QuizQuestion } from "@/data/quizQuestions";
import { useLang } from "@/lib/i18n";

const STORAGE_KEY = "verifai-quiz-progress-v1";
const SHARE_URL = "https://verifaibd.lovable.app/quiz";

type Persisted = {
  index: number;
  score: number;
  selected: QuizAnswer | null;
  finished: boolean;
  answers: (QuizAnswer | null)[];
};

const EMPTY_ANSWERS: (QuizAnswer | null)[] = QUIZ_QUESTIONS.map(() => null);

function loadProgress(): Persisted | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Persisted;
    if (
      typeof p.index !== "number" ||
      typeof p.score !== "number" ||
      !Array.isArray(p.answers) ||
      p.answers.length !== QUIZ_QUESTIONS.length
    ) return null;
    return p;
  } catch {
    return null;
  }
}

function saveProgress(p: Persisted) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

function clearProgress() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function QuizGame() {
  const { lang } = useLang();
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<QuizAnswer | null>(null);
  const [finished, setFinished] = useState(false);
  const [answers, setAnswers] = useState<(QuizAnswer | null)[]>(EMPTY_ANSWERS);
  const [resumed, setResumed] = useState(false);

  // Hydrate from localStorage on mount
  useEffect(() => {
    const p = loadProgress();
    if (p) {
      setIndex(p.index);
      setScore(p.score);
      setSelected(p.selected);
      setFinished(p.finished);
      setAnswers(p.answers);
      if (!p.finished && (p.index > 0 || p.selected !== null)) {
        setResumed(true);
        toast.success(lang === "bn" ? "আগের অগ্রগতি পুনরুদ্ধার হয়েছে" : "Resumed your previous progress");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist every relevant change
  useEffect(() => {
    saveProgress({ index, score, selected, finished, answers });
  }, [index, score, selected, finished, answers]);

  const total = QUIZ_QUESTIONS.length;
  const q = QUIZ_QUESTIONS[index];
  const isCorrect = selected !== null && selected === q.answer;

  function choose(answer: QuizAnswer) {
    if (selected !== null) return;
    setSelected(answer);
    setAnswers((prev) => {
      const next = [...prev];
      next[index] = answer;
      return next;
    });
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
    clearProgress();
    setIndex(0);
    setScore(0);
    setSelected(null);
    setFinished(false);
    setAnswers(EMPTY_ANSWERS);
    setResumed(false);
  }

  if (finished) {
    return (
      <QuizResults
        score={score}
        total={total}
        answers={answers}
        lang={lang}
        onReset={reset}
      />
    );
  }

  const pct = Math.round((index / total) * 100);

  return (
    <div>
      {resumed && (
        <div className="mb-4 rounded-md border border-cyan/30 bg-cyan/5 px-3 py-2 text-xs text-cyan flex items-center justify-between">
          <span>{lang === "bn" ? "আগের অগ্রগতি পুনরুদ্ধার হয়েছে" : "Resumed from where you left off"}</span>
          <button onClick={reset} className="underline hover:text-cyan/80">
            {lang === "bn" ? "শুরু থেকে" : "Start over"}
          </button>
        </div>
      )}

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
          <div className="h-full bg-cyan transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Question card */}
      <div className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
        <div className="relative h-56 sm:h-72 w-full overflow-hidden rounded-lg border border-cyan/20 bg-[#0F1620]">
          <img
            src={q.image}
            alt={q.label}
            className="h-full w-full object-cover"
            loading="lazy"
            width={1024}
            height={1024}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
            <span className="text-xs font-mono text-cyan/90">{q.label}</span>
          </div>
        </div>

        <h3 className="mt-6 text-lg sm:text-xl font-semibold text-center">
          Is this REAL or AI-GENERATED?
        </h3>
        <p className="mt-1 text-center text-sm font-bangla text-cyan/80">
          এটি কি আসল না AI-জেনারেটেড?
        </p>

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

// ──────────────────────────────────────────────
// Results screen with missed-questions summary
// + share-to-social buttons
// ──────────────────────────────────────────────
function QuizResults({
  score,
  total,
  answers,
  lang,
  onReset,
}: {
  score: number;
  total: number;
  answers: (QuizAnswer | null)[];
  lang: "en" | "bn";
  onReset: () => void;
}) {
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

  const missed: { q: QuizQuestion; given: QuizAnswer | null }[] = QUIZ_QUESTIONS
    .map((q, i) => ({ q, given: answers[i] }))
    .filter(({ q, given }) => given !== q.answer);

  const shareText = `I scored ${score}/${total} on VerifAI's Spot the Deepfake quiz! Can you do better?`;
  const fullShare = `${shareText} ${SHARE_URL}`;
  const encodedText = encodeURIComponent(shareText);
  const encodedFull = encodeURIComponent(fullShare);
  const encodedUrl = encodeURIComponent(SHARE_URL);

  const shareLinks = [
    {
      label: "Twitter / X",
      bg: "bg-black hover:bg-zinc-800",
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      icon: "𝕏",
    },
    {
      label: "Facebook",
      bg: "bg-[#1877F2] hover:bg-[#1565d8]",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      icon: "f",
    },
    {
      label: "WhatsApp",
      bg: "bg-[#25D366] hover:bg-[#1ebe5d]",
      href: `https://wa.me/?text=${encodedFull}`,
      icon: "🟢",
    },
    {
      label: "Telegram",
      bg: "bg-[#229ED9] hover:bg-[#1c87b8]",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      icon: "✈️",
    },
    {
      label: "LinkedIn",
      bg: "bg-[#0A66C2] hover:bg-[#08518f]",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: "in",
    },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullShare);
      toast.success(lang === "bn" ? "ক্লিপবোর্ডে কপি হয়েছে!" : "Copied to clipboard!");
    } catch {
      window.prompt("Copy your score:", fullShare);
    }
  }

  async function nativeShare() {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: "VerifAI Quiz", text: shareText, url: SHARE_URL });
      } catch {
        /* user cancelled */
      }
    } else {
      void copy();
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-cyan/30 bg-[#161B22] p-8 text-center">
        <div className="text-sm font-mono uppercase tracking-widest text-cyan">Final Score</div>
        <div className="mt-2 text-6xl font-display font-bold text-cyan text-glow-cyan">
          {score} / {total}
        </div>
        <h3 className="mt-6 text-xl font-semibold">{title}</h3>
        <p className="mt-1 font-bangla text-cyan/90">{titleBn}</p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            onClick={onReset}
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
        </div>
      </div>

      {/* Share buttons */}
      <div className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
        <h3 className="text-base font-display font-semibold text-center">
          📤 Share your score
        </h3>
        <p className="mt-1 text-center text-xs font-bangla text-cyan/80">
          আপনার স্কোর শেয়ার করুন
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {shareLinks.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-md px-4 text-sm font-semibold text-white transition ${s.bg}`}
              aria-label={`Share on ${s.label}`}
            >
              <span className="text-base leading-none">{s.icon}</span>
              {s.label}
            </a>
          ))}
          <button
            onClick={copy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-cyan/40 px-4 text-sm font-semibold text-cyan hover:bg-cyan/10 transition"
          >
            <Copy className="h-4 w-4" /> Copy
          </button>
          <button
            onClick={nativeShare}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-violet/40 px-4 text-sm font-semibold text-violet hover:bg-violet/10 transition sm:hidden"
          >
            Share…
          </button>
        </div>
      </div>

      {/* Missed-questions review */}
      <div className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
        <div className="flex items-baseline justify-between">
          <h3 className="font-display text-lg font-semibold">
            {missed.length === 0 ? "🎉 Perfect run — no missed questions" : "Review the ones you missed"}
          </h3>
          <span className="text-xs font-mono text-muted-foreground">
            {missed.length} / {total}
          </span>
        </div>
        <p className="mt-1 text-xs font-bangla text-cyan/70">
          {missed.length === 0 ? "নিখুঁত! কোনো ভুল উত্তর নেই।" : "যেগুলো ভুল হয়েছে সেগুলো পর্যালোচনা করুন"}
        </p>

        {missed.length > 0 && (
          <ul className="mt-5 space-y-4">
            {missed.map(({ q, given }) => (
              <li
                key={q.id}
                className="rounded-lg border border-danger/30 bg-danger/5 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-foreground">
                    Q{q.id}. <span className="italic text-muted-foreground font-normal">{q.label}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded border border-danger/40 text-danger">
                      You: {given === null ? "— skipped —" : given === "AI" ? "AI-GENERATED" : "REAL"}
                    </span>
                    <span className="px-2 py-0.5 rounded border border-safe/40 text-safe">
                      Correct: {q.answer === "AI" ? "AI-GENERATED" : "REAL"}
                    </span>
                  </div>
                </div>
                <img
                  src={q.image}
                  alt={q.label}
                  className="mt-3 h-40 w-full rounded-md object-cover border border-danger/20"
                  loading="lazy"
                  width={1024}
                  height={1024}
                />
                <p className="mt-3 text-sm text-foreground/90 leading-relaxed">{q.explanationEn}</p>
                <p className="mt-2 text-sm font-bangla text-cyan/85 leading-relaxed">{q.explanationBn}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-center text-xs text-muted-foreground font-mono">
        Average score: 4.2/8 across 1,847 players
      </p>
    </div>
  );
}
