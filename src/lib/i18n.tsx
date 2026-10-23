import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "bn";
type Ctx = { lang: Lang; setLang: (l: Lang) => void; toggle: () => void };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {}, toggle: () => {} });

const STRINGS = {
  "nav.overview": { en: "Overview", bn: "সংক্ষিপ্ত বিবরণ" },
  "nav.how": { en: "How it works", bn: "কীভাবে কাজ করে" },
  "nav.results": { en: "Results", bn: "ফলাফল" },
  "nav.limits": { en: "Limitations", bn: "সীমাবদ্ধতা" },
  "nav.demo": { en: "Demo", bn: "ডেমো" },
  "nav.trust": { en: "Trust Center", bn: "ট্রাস্ট সেন্টার" },
  "nav.developers": { en: "Developers", bn: "ডেভেলপার" },
  "nav.pricing": { en: "Pricing", bn: "প্রাইসিং" },
  "nav.model": { en: "Model", bn: "মডেল" },
  "nav.architecture": { en: "Architecture", bn: "আর্কিটেকচার" },
  "nav.modelcard": { en: "Model Card", bn: "মডেল কার্ড" },
  "cta.kaggle": { en: "View Model on Kaggle", bn: "Kaggle-এ মডেল দেখুন" },
  "cta.demo": { en: "Try the Demo", bn: "ডেমো ব্যবহার করুন" },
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
