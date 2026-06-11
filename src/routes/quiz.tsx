import { createFileRoute } from "@tanstack/react-router";
import { QuizGame } from "@/components/quiz/QuizGame";

export const Route = createFileRoute("/quiz")({
  head: () => ({
    meta: [
      { title: "Spot the Deepfake — VerifAI Quiz" },
      { name: "description", content: "Test your skills against 8 real cases. Can you tell AI from reality? Play VerifAI's Spot the Deepfake quiz." },
      { property: "og:title", content: "Spot the Deepfake — VerifAI Quiz" },
      { property: "og:description", content: "Think you can tell real from AI? Test yourself with 8 real cases." },
    ],
  }),
  component: QuizPage,
});

function QuizPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <header className="text-center mb-8">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">Spot the Deepfake</h1>
        <p className="mt-2 text-xl font-bangla text-cyan/90">ডিপফেক চিনুন — পারবেন কি?</p>
        <p className="mt-4 text-muted-foreground">
          Think you can tell real from AI? Test yourself with 8 real cases.
        </p>
      </header>
      <QuizGame />
    </main>
  );
}
