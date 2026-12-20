import type { ChatLanguage, ChatLanguagePreference } from "./types";

const BANGLA_SCRIPT_RE = /[\u0980-\u09FF]/;

const BANGLISH_MARKERS = new Set([
  "ami",
  "amake",
  "amar",
  "amader",
  "apni",
  "apnar",
  "tumi",
  "tomar",
  "tomake",
  "eta",
  "eita",
  "ota",
  "ei",
  "ta",
  "ti",
  "ki",
  "naki",
  "na",
  "asol",
  "ashol",
  "nokol",
  "bhua",
  "vuya",
  "mittha",
  "shotti",
  "sotti",
  "koro",
  "korbo",
  "korte",
  "korben",
  "korun",
  "korle",
  "korsen",
  "chai",
  "chaichi",
  "chaile",
  "lagbe",
  "lagbo",
  "koto",
  "khoroch",
  "daam",
  "dam",
  "hisab",
  "hishab",
  "kemon",
  "kivabe",
  "kibhabe",
  "keno",
  "ache",
  "ase",
  "nai",
  "nei",
  "hobe",
  "hoy",
  "hoise",
  "hocche",
  "dekhao",
  "dekhau",
  "dekho",
  "dekhbo",
  "dekhun",
  "jaachai",
  "jachai",
  "parbo",
  "parben",
  "parbe",
  "bhai",
  "vai",
  "apu",
  "bolen",
  "bolun",
  "bolo",
  "bujhao",
  "bujhie",
  "bujhlam",
  "ekta",
  "akta",
  "ekhon",
  "akhon",
  "tahole",
  "kintu",
  "ar",
  "ba",
  "kotha",
  "chobi",
  "chhobi",
  "video",
  "bangla",
  "banglish",
  "kono",
  "kichu",
  "bhalo",
  "valo",
  "dhonnobad",
  "assalamu",
  "assalamualaikum",
  "alaikum",
  "salam",
]);

const BANGLISH_STRONG_WORDS = new Set([
  "naki",
  "asol",
  "ashol",
  "nokol",
  "bhua",
  "vuya",
  "mittha",
  "shotti",
  "sotti",
  "koro",
  "korbo",
  "korte",
  "korben",
  "korun",
  "korle",
  "chai",
  "chaichi",
  "lagbe",
  "lagbo",
  "koto",
  "khoroch",
  "kivabe",
  "kibhabe",
  "keno",
  "ache",
  "ase",
  "nai",
  "hobe",
  "hocche",
  "jaachai",
  "jachai",
  "amar",
  "amake",
  "apni",
  "apnar",
  "tumi",
  "tomar",
  "eta",
  "eita",
  "chobi",
  "chhobi",
  "dhonnobad",
  "bhalo",
  "valo",
  "kemon",
  "bujhao",
  "bujhie",
  "tahole",
  "assalamu",
  "assalamualaikum",
]);

/**
 * Detects whether user input is written in Bangla script, Banglish (Romanized Bengali),
 * or English. Falls back to `fallbackLanguage` when input is very short or ambiguous.
 */
export function detectChatLanguage(
  text: string,
  fallbackLanguage: ChatLanguage = "en",
): ChatLanguage {
  if (BANGLA_SCRIPT_RE.test(text)) {
    return "bn";
  }

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let strongHits = 0;
  let totalHits = 0;
  for (const tok of tokens) {
    if (BANGLISH_STRONG_WORDS.has(tok)) strongHits++;
    if (BANGLISH_MARKERS.has(tok)) totalHits++;
  }

  if (strongHits >= 1 || totalHits >= 2) {
    return "banglish";
  }

  if (tokens.length <= 2 && !/[a-z]{4,}/i.test(text)) {
    return fallbackLanguage;
  }

  return "en";
}

export function resolveChatLanguage(
  text: string,
  preference: ChatLanguagePreference = "auto",
  fallbackLanguage: ChatLanguage = "en",
): ChatLanguage {
  if (preference !== "auto") return preference;
  return detectChatLanguage(text, fallbackLanguage);
}

const BN_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function normalizeDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BN_DIGITS[ch] ?? ch);
}
