import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "bn";
type Ctx = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {}, toggle: () => {} });

const STRINGS = {
  // Nav
  "nav.home": { en: "Home", bn: "হোম" },
  "nav.detection": { en: "Detection", bn: "ডিটেকশন" },
  "nav.about": { en: "About", bn: "আমাদের সম্পর্কে" },
  "nav.research": { en: "Research", bn: "গবেষণা" },
  "nav.detect": { en: "Detect", bn: "ডিটেক্ট" },
  "nav.imageAi": { en: "AI Image Check", bn: "AI ছবি যাচাই" },
  "nav.dashboard": { en: "Dashboard", bn: "ড্যাশবোর্ড" },
  "nav.community": { en: "Community", bn: "কমিউনিটি" },
  "nav.quiz": { en: "Quiz", bn: "কুইজ" },
  "nav.laws": { en: "Laws", bn: "আইন" },
  "nav.docs": { en: "Docs", bn: "ডকস" },
  "nav.report": { en: "🚨 Report", bn: "🚨 রিপোর্ট" },
  "nav.tryFree": { en: "Try Free →", bn: "ফ্রি ট্রাই →" },
  "nav.login": { en: "Login", bn: "লগইন" },
  "nav.logout": { en: "Logout", bn: "লগআউট" },

  // Hero
  "hero.title": { en: "Detect Deepfakes with AI", bn: "AI দিয়ে ডিপফেক সনাক্ত করুন" },
  "hero.subtitle": { en: "Protect Bangladesh from misinformation", bn: "বাংলাদেশকে মিথ্যা তথ্য থেকে রক্ষা করুন" },
  "hero.uploadVideo": { en: "Upload Video", bn: "ভিডিও আপলোড করুন" },
  "hero.learnMore": { en: "Learn More", bn: "আরও জানুন" },
  "hero.analyzeNow": { en: "Analyze Now", bn: "এখনই বিশ্লেষণ করুন" },

  // Detect
  "detect.uploadPrompt": { en: "Upload your video for analysis", bn: "বিশ্লেষণের জন্য আপনার ভিডিও আপলোড করুন" },
  "detect.dragDrop": { en: "Drag & drop your video here", bn: "এখানে আপনার ভিডিও টেনে আনুন" },
  "detect.orBrowse": { en: "or click to browse", bn: "অথবা ক্লিক করুন" },
  "detect.analyzing": { en: "Analyzing...", bn: "বিশ্লেষণ করা হচ্ছে..." },
  "detect.resultFake": { en: "Result: FAKE", bn: "ফলাফল: নকল" },
  "detect.resultReal": { en: "Result: REAL", bn: "ফলাফল: আসল" },
  "detect.confidence": { en: "Confidence Score", bn: "নির্ভরযোগ্যতার স্কোর" },
  "detect.fakeMsg": { en: "This video appears to be a deepfake", bn: "এই ভিডিওটি ডিপফেক বলে মনে হচ্ছে" },
  "detect.realMsg": { en: "This video appears to be authentic", bn: "এই ভিডিওটি আসল বলে মনে হচ্ছে" },
  "detect.warning": { en: "Warning: Deepfake Detected!", bn: "সতর্কতা: ডিপফেক সনাক্ত হয়েছে!" },

  // About / Model
  "about.model": { en: "Our AI Model", bn: "আমাদের AI মডেল" },
  "about.dataset": { en: "Training Dataset", bn: "প্রশিক্ষণ ডেটাসেট" },
  "about.accuracy": { en: "Accuracy", bn: "নির্ভুলতা" },

  // Dataset section
  "datasets.title": { en: "Training Datasets", bn: "প্রশিক্ষণ ডেটাসেট" },
  "datasets.subtitle": {
    en: "Our deepfake detection system is trained on FOUR comprehensive datasets for maximum accuracy and robustness.",
    bn: "আমাদের ডিপফেক সনাক্তকরণ সিস্টেম সর্বোচ্চ নির্ভুলতার জন্য চারটি ডেটাসেটে প্রশিক্ষিত।",
  },
  "datasets.real": { en: "Real", bn: "আসল" },
  "datasets.fake": { en: "Fake", bn: "নকল" },
  "datasets.total": { en: "Total", bn: "মোট" },
  "datasets.combined": { en: "Combined Training Stats", bn: "সম্মিলিত পরিসংখ্যান" },
  "datasets.totalVideos": { en: "Total Training Videos", bn: "মোট ভিডিও" },
  "datasets.totalFake": { en: "Total Fake Videos", bn: "মোট নকল ভিডিও" },
  "datasets.countries": { en: "Countries Represented", bn: "অন্তর্ভুক্ত দেশ" },
  "datasets.hours": { en: "Combined Hours", bn: "মোট ঘণ্টা" },
} as const;

export type StringKey = keyof typeof STRINGS;

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("verifai-lang") as Lang | null;
    if (saved === "en" || saved === "bn") {
      setLangState(saved);
      return;
    }
    // Browser-language default: Bengali for bn-* locales
    const nav = (navigator.language || "").toLowerCase();
    if (nav.startsWith("bn")) setLangState("bn");
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") localStorage.setItem("verifai-lang", l);
  };
  return (
    <LangCtx.Provider value={{ lang, setLang, toggle: () => setLang(lang === "en" ? "bn" : "en") }}>
      {children}
    </LangCtx.Provider>
  );
}
export const useLang = () => useContext(LangCtx);
export const t = (en: string, bn: string, lang: Lang) => (lang === "bn" ? bn : en);

export function useT() {
  const { lang } = useLang();
  return (key: StringKey) => STRINGS[key][lang];
}
