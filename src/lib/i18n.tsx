import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "bn";
type Ctx = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {}, toggle: () => {} });

const STRINGS = {
  "nav.analyze": { en: "Analyze", bn: "বিশ্লেষণ" },
  "nav.how": { en: "How it works", bn: "কীভাবে কাজ করে" },
  "nav.results": { en: "Results", bn: "ফলাফল" },
  "nav.trust": { en: "Trust", bn: "ট্রাস্ট" },
  "nav.developers": { en: "Developers", bn: "ডেভেলপার" },
  "nav.model": { en: "Model", bn: "মডেল" },
  "cta.kaggle": { en: "View Model on Kaggle", bn: "Kaggle-এ মডেল দেখুন" },
  "cta.hf": { en: "Open on Hugging Face", bn: "Hugging Face-এ খুলুন" },
  "cta.analyze": { en: "Analyze a video", bn: "ভিডিও বিশ্লেষণ করুন" },
} as const;

export type StringKey = keyof typeof STRINGS;

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("verifai-lang") as Lang | null;
    if (saved === "en" || saved === "bn") {
      setLangState(saved);
      document.documentElement.lang = saved;
      return;
    }
    // Browser-language default: Bengali for bn-* locales
    const nav = (navigator.language || "").toLowerCase();
    if (nav.startsWith("bn")) setLangState("bn");
  }, []);
  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof document !== "undefined") document.documentElement.lang = l;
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
