import q1Img from "@/assets/quiz/q1_ai_politician.jpg";
import q2Img from "@/assets/quiz/q2_real_crowd.jpg";
import q3Img from "@/assets/quiz/q3_ai_ceo.jpg";
import q4Img from "@/assets/quiz/q4_real_historical.jpg";
import q5Img from "@/assets/quiz/q5_ai_anchor.jpg";
import q6Img from "@/assets/quiz/q6_real_selfie.jpg";
import q7Img from "@/assets/quiz/q7_ai_voice.jpg";
import q8Img from "@/assets/quiz/q8_real_sports.jpg";

export type QuizAnswer = "REAL" | "AI";

export type QuizQuestion = {
  id: number;
  label: string;
  image: string;
  answer: QuizAnswer;
  explanationEn: string;
  explanationBn: string;
};

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    label: "Portrait photo",
    image: q1Img,
    answer: "AI",
    explanationEn:
      "Notice the unnatural eye reflections and slight asymmetry in the iris — both irises should catch light similarly in a real photo. The hair strands also merge unnaturally at the edges.",
    explanationBn:
      "চোখের প্রতিবিম্ব অস্বাভাবিক এবং তারার অ্যাসিমেট্রি লক্ষ্য করুন — এটি AI-জেনারেটেড ইমেজের সাধারণ লক্ষণ।",
  },
  {
    id: 2,
    label: "Street scene",
    image: q2Img,
    answer: "REAL",
    explanationEn:
      "This is authentic. The natural depth-of-field blur on background objects, dust particles in the air, and slight motion blur on a passing vehicle all indicate real camera capture.",
    explanationBn:
      "এটি আসল ছবি। পেছনের ব্যাকগ্রাউন্ডের স্বাভাবিক ব্লার এবং বাতাসে ধূলিকণা ক্যামেরায় তোলা ছবির লক্ষণ।",
  },
  {
    id: 3,
    label: "Group photo at event",
    image: q3Img,
    answer: "AI",
    explanationEn:
      "Look closely at the hands — one person has six fingers and another has misaligned knuckles. AI still struggles with anatomical correctness in group shots.",
    explanationBn:
      "হাতগুলো ভালো করে দেখুন — একজনের ছয়টি আঙুল এবং অপরজনের নকশায় ত্রুটি রয়েছে। AI এখনো হাতের গঠনে ভুল করে।",
  },
  {
    id: 4,
    label: "Food photography",
    image: q4Img,
    answer: "REAL",
    explanationEn:
      "The water droplets on the vegetables have natural surface tension shapes and varying light refractions. Each droplet reflects the environment slightly differently — AI tends to make them too uniform.",
    explanationBn:
      "সবজির উপর জলের ফোঁটাগুলো স্বাভাবিকভাবে ভিন্ন আকার নিয়েছে — AI সাধারণত একই আকার দেয়।",
  },
  {
    id: 5,
    label: "Architecture interior",
    image: q5Img,
    answer: "AI",
    explanationEn:
      "The perspective lines of the ceiling beams don't converge to a single vanishing point. The shadows cast by furniture conflict with the apparent light source direction.",
    explanationBn:
      "সিলিং এর লাইনগুলো একই বিন্দুতে মিলিত হয়নি এবং আসবাবের ছায়া আলোর দিকের সাথে মিলছে না।",
  },
  {
    id: 6,
    label: "Pet/animal photo",
    image: q6Img,
    answer: "REAL",
    explanationEn:
      "The fur has individual strand variation with natural clumping and matting. The catchlight in the eyes matches the ambient lighting perfectly — AI-generated fur often looks painted or overly smooth.",
    explanationBn:
      "চামড়ার লোমের স্বাভাবিক বৈচিত্র্য এবং চোখের আলোর প্রতিফলন বাস্তব ছবির লক্ষণ।",
  },
  {
    id: 7,
    label: "Product display",
    image: q7Img,
    answer: "AI",
    explanationEn:
      "The text on the product packaging is garbled nonsense upon closer inspection. AI cannot reliably generate coherent text — letters merge into each other or form unrecognizable symbols.",
    explanationBn:
      "পণ্যের প্যাকেজিং-এ লেখাগুলো কাছ থেকে দেখলে অর্থহীন — AI এখনো নির্ভরযোগ্য পাঠ্য তৈরি করতে পারে না।",
  },
  {
    id: 8,
    label: "Nature landscape",
    image: q8Img,
    answer: "REAL",
    explanationEn:
      "The atmospheric haze follows natural depth cues — distant mountains are hazier while foreground rocks have sharp detail. Cloud formations have realistic turbulence patterns that AI often oversimplifies.",
    explanationBn:
      "দূরের পর্বতের কুয়াশা এবং আকাশের মেঘের স্বাভাবিক ঘূর্ণন — এটি বাস্তব ল্যান্ডস্কেপের লক্ষণ।",
  },
];
