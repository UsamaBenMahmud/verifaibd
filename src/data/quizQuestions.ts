export type QuizAnswer = "REAL" | "AI";

export type QuizQuestion = {
  id: number;
  label: string;
  answer: QuizAnswer;
  explanationEn: string;
  explanationBn: string;
};

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    label: "AI Politician giving speech",
    answer: "AI",
    explanationEn:
      "Notice the unnatural blink rate and slight blur at the jawline edge — classic signs of face-swap deepfakes. The lighting on the face doesn't match the background lighting direction.",
    explanationBn:
      "অস্বাভাবিক চোখের পলক এবং চোয়ালের কিনারায় ঝাপসা ভাব লক্ষ্য করুন — এটি ফেস-সোয়াপ ডিপফেকের সাধারণ লক্ষণ।",
  },
  {
    id: 2,
    label: "Photo of a crowd at a rally",
    answer: "REAL",
    explanationEn:
      "This is an authentic press photo. Real crowd photos have natural variance in lighting, shadow direction, and imperfect framing — AI-generated crowds tend to have repeating patterns or impossible hand/face positions.",
    explanationBn:
      "এটি একটি আসল প্রেস ছবি। বাস্তব ভিড়ের ছবিতে আলো এবং ছায়ায় স্বাভাবিক ভিন্নতা থাকে।",
  },
  {
    id: 3,
    label: "AI-generated 'CEO' product endorsement video",
    answer: "AI",
    explanationEn:
      "The mouth movements don't perfectly sync with the audio — a common artifact in voice-cloned + lip-synced deepfakes. Also notice the unnaturally smooth skin texture with no pores visible.",
    explanationBn:
      "মুখের নড়াচড়া অডিওর সাথে ঠিকমতো মেলে না — এটি ভয়েস-ক্লোন করা ডিপফেকের সাধারণ ত্রুটি।",
  },
  {
    id: 4,
    label: "Old black and white historical photo",
    answer: "REAL",
    explanationEn:
      "Authentic historical photographs show film grain, natural age-related degradation, and period-accurate clothing/equipment details that are extremely hard for AI to replicate consistently.",
    explanationBn:
      "আসল ঐতিহাসিক ছবিতে ফিল্ম গ্রেইন এবং স্বাভাবিক বার্ধক্যজনিত ক্ষয় দেখা যায়।",
  },
  {
    id: 5,
    label: "AI-generated 'breaking news' anchor video",
    answer: "AI",
    explanationEn:
      "Look at the ears and hair strands — AI struggles with fine details like individual hair strands and ear cartilage shape, often rendering them as blurred or simplified shapes.",
    explanationBn:
      "কান এবং চুলের সূক্ষ্ম অংশ লক্ষ্য করুন — AI প্রায়ই এগুলো ঝাপসা বা সরলীকৃত করে দেখায়।",
  },
  {
    id: 6,
    label: "Selfie photo at a tourist landmark",
    answer: "REAL",
    explanationEn:
      "Natural selfies have authentic motion blur, realistic depth-of-field falloff, and consistent shadow physics between the person and background — all things AI generators frequently get subtly wrong.",
    explanationBn:
      "স্বাভাবিক সেলফিতে বাস্তব মোশন ব্লার এবং সামঞ্জস্যপূর্ণ ছায়া দেখা যায়।",
  },
  {
    id: 7,
    label: "AI voice-cloned audio of a 'family member' asking for money",
    answer: "AI",
    explanationEn:
      "Voice clones often have a slightly flat emotional tone, unnatural pauses between words, and a subtle robotic quality in sibilant sounds (s, sh, f) that's hard to detect but present under analysis.",
    explanationBn:
      "ভয়েস ক্লোনে আবেগের স্বর কিছুটা সমতল এবং শব্দের মাঝে অস্বাভাবিক বিরতি থাকে।",
  },
  {
    id: 8,
    label: "Sports match action photo",
    answer: "REAL",
    explanationEn:
      "Real sports photography captures authentic motion blur on fast-moving limbs/balls, crowd reactions that are contextually appropriate, and jersey/equipment details consistent with the actual team and era.",
    explanationBn:
      "আসল খেলার ছবিতে দ্রুত গতির অঙ্গ-প্রত্যঙ্গে স্বাভাবিক মোশন ব্লার দেখা যায়।",
  },
];
