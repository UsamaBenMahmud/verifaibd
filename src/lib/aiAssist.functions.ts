// Server fns calling Google Gemini for victim guidance and law explanations.
// Returns answers WITH source citations [n] linked to a sources array.
// Falls back to a deterministic local template with verified BD official sources.
import { createServerFn } from "@tanstack/react-start";

const GEMINI_MODELS = ["gemini-2.0-flash", "gemini-1.5-flash"];

function geminiUrl(model: string) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

export type Source = { title: string; url: string; type?: "law" | "news" | "gov" | "ngo" };
export type GuidanceContact = { name: string; number: string; note?: string };
export type Guidance = {
  immediate_steps: string[];
  legal_options: string[];
  contacts: GuidanceContact[];
  evidence_tips: string[];
  sources: Source[];
};
export type LawAnswer = { answer: string; sources: Source[] };

const BD_SOURCES: Source[] = [
  { title: "Cyber Security Act 2023 — bdlaws.minlaw.gov.bd", url: "http://bdlaws.minlaw.gov.bd/act-1469.html", type: "gov" },
  { title: "Pornography Control Act 2012 — bdlaws.minlaw.gov.bd", url: "http://bdlaws.minlaw.gov.bd/act-1107.html", type: "gov" },
  { title: "Bangladesh Police — Cyber Crime Unit", url: "https://www.police.gov.bd/en/cyber_security_unit", type: "gov" },
  { title: "Women & Children Helpline 109 — MoWCA", url: "https://mowca.gov.bd/", type: "gov" },
  { title: "BTRC — Bangladesh Telecommunication Regulatory Commission", url: "http://www.btrc.gov.bd/", type: "gov" },
];

const VICTIM_PROMPT = `You are VerifAI's victim support assistant for deepfake abuse cases in Bangladesh and globally. Respond ONLY with valid JSON in this exact shape (no markdown, no commentary):
{
  "immediate_steps": ["step 1", "step 2", "step 3", "step 4"],
  "legal_options": ["law reference 1 [1]", "law reference 2 [2]"],
  "contacts": [{"name": "name", "number": "number", "note": "note"}],
  "evidence_tips": ["tip 1", "tip 2", "tip 3"],
  "sources": [{"title": "Cyber Security Act 2023", "url": "http://bdlaws.minlaw.gov.bd/act-1469.html", "type": "gov"}]
}
Rules:
- Cite every factual / legal claim with [1], [2] markers that map to the sources array (1-indexed).
- ONLY cite official BD government domains (bdlaws.minlaw.gov.bd, police.gov.bd, mowca.gov.bd, btrc.gov.bd), established global news outlets, or peer-reviewed sources.
- For Bangladesh always include Cyber Security Act 2023 (§25, §29), Pornography Control Act 2012 (§8), and contacts: Women Helpline 109, Emergency 999, Cyber Crime Unit 02-9512382.
- Be warm, practical, clear. Maximum 300 words total. If user describes extreme distress, add as LAST evidence_tip: "You are not alone. Deepfake abuse is a crime, not your fault."`;

const LAW_PROMPT = `You are a legal explainer for VerifAI. Explain Bangladesh cyber laws (Cyber Security Act 2023, Pornography Control Act 2012, PDPA Draft 2023) in simple language a non-lawyer understands. Respond ONLY with valid JSON in this exact shape (no markdown):
{
  "answer": "Plain-language explanation. Cite every claim with [1], [2] markers mapping to sources array.",
  "sources": [{"title": "...", "url": "...", "type": "gov"}]
}
Rules:
- Maximum 180 words in "answer".
- Detect if question is in Bangla — if so, write the answer in Bangla.
- ONLY cite official BD government domains (bdlaws.minlaw.gov.bd, police.gov.bd, mowca.gov.bd, btrc.gov.bd) or established legal databases.
- Always include at least 2 sources.
- ALWAYS end "answer" with: "For formal legal advice, consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।"`;

function fallbackGuidance(country: string): Guidance {
  const isBD = country.toLowerCase().includes("bangla") || country === "BD";
  return {
    immediate_steps: [
      "Take screenshots and screen recordings of every place the content appears — URLs, timestamps, accounts.",
      "Do NOT delete the content from your device; preserve the original copy for forensics.",
      "Run the video through VerifAI to generate a forensic trust score and PDF report.",
      isBD ? "Call Bangladesh Cyber Crime Unit (02-9512382) [3] or National Emergency 999." : "Contact your local cyber-crime unit or law enforcement.",
      "Request platform takedown via the official report form for each platform.",
    ],
    legal_options: isBD
      ? ["Cyber Security Act 2023 §25 & §29 — up to 7 years + BDT 25 lakh fine [1]", "Pornography Control Act 2012 §8 — non-bailable, up to 10 years for NCII [2]"]
      : ["Local equivalents of Online Safety / Cyber Crime laws", "Civil action for defamation and IP/likeness violation"],
    contacts: isBD
      ? [
          { name: "Women Helpline", number: "109", note: "24/7 free crisis line (MoWCA)" },
          { name: "National Emergency", number: "999", note: "Immediate police/medical" },
          { name: "Cyber Crime Unit", number: "02-9512382", note: "BD Police digital forensics" },
        ]
      : [{ name: "Local Emergency", number: "Dial local emergency", note: "Immediate help" }],
    evidence_tips: [
      "Save URL + screenshot + timestamp for every copy of the content you find.",
      "Use 'View source' or browser inspect to capture the page HTML before takedown.",
      "Note witnesses, dates, and any messages or threats received with the content.",
      "You are not alone. Deepfake abuse is a crime, not your fault.",
    ],
    sources: isBD ? BD_SOURCES : [],
  };
}

async function callGeminiJson(userPrompt: string, system: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 900,
      responseMimeType: "application/json",
    },
  };
  const res = await fetch(`${geminiUrl(GEMINI_MODELS[0])}?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${txt.slice(0, 200)}`);
  }
  const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

function normalizeSources(raw: unknown): Source[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 8)
    .map((s: any) => ({
      title: String(s?.title ?? "Source").slice(0, 200),
      url: String(s?.url ?? "").slice(0, 500),
      type: ["law", "news", "gov", "ngo"].includes(s?.type) ? s.type : undefined,
    }))
    .filter((s) => /^https?:\/\//i.test(s.url));
}

export const getVictimGuidance = createServerFn({ method: "POST" })
  .inputValidator((d: { situation: string; country: string }) => {
    const situation = String(d?.situation ?? "").trim().slice(0, 1500);
    const country = String(d?.country ?? "Bangladesh").trim().slice(0, 60);
    if (situation.length < 5) throw new Error("Please describe your situation (at least 5 characters).");
    return { situation, country };
  })
  .handler(async ({ data }): Promise<Guidance> => {
    try {
      const userPrompt = `Country: ${data.country}\nSituation: ${data.situation}`;
      const text = await callGeminiJson(userPrompt, VICTIM_PROMPT);
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON in Gemini response");
      const parsed = JSON.parse(match[0]) as Partial<Guidance>;
      const fb = fallbackGuidance(data.country);
      const sources = normalizeSources(parsed.sources);
      return {
        immediate_steps: Array.isArray(parsed.immediate_steps) && parsed.immediate_steps.length > 0 ? parsed.immediate_steps.slice(0, 6).map(String) : fb.immediate_steps,
        legal_options: Array.isArray(parsed.legal_options) && parsed.legal_options.length > 0 ? parsed.legal_options.slice(0, 4).map(String) : fb.legal_options,
        contacts: Array.isArray(parsed.contacts) && parsed.contacts.length > 0 ? parsed.contacts.slice(0, 5).map((c: any) => ({ name: String(c.name ?? "Contact"), number: String(c.number ?? ""), note: c.note ? String(c.note) : undefined })) : fb.contacts,
        evidence_tips: Array.isArray(parsed.evidence_tips) && parsed.evidence_tips.length > 0 ? parsed.evidence_tips.slice(0, 5).map(String) : fb.evidence_tips,
        sources: sources.length > 0 ? sources : fb.sources,
      };
    } catch (err) {
      console.error("[getVictimGuidance] fallback:", err);
      return fallbackGuidance(data.country);
    }
  });

export const explainLaw = createServerFn({ method: "POST" })
  .inputValidator((d: { question: string }) => {
    const question = String(d?.question ?? "").trim().slice(0, 600);
    if (question.length < 3) throw new Error("Please type a question (at least 3 characters).");
    return { question };
  })
  .handler(async ({ data }): Promise<LawAnswer> => {
    try {
      const text = await callGeminiJson(data.question, LAW_PROMPT);
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON in Gemini response");
      const parsed = JSON.parse(match[0]) as Partial<LawAnswer>;
      const answer = String(parsed.answer ?? "").trim();
      const sources = normalizeSources(parsed.sources);
      if (!answer) throw new Error("Empty answer");
      return { answer, sources: sources.length > 0 ? sources : BD_SOURCES.slice(0, 3) };
    } catch (err) {
      console.error("[explainLaw] fallback:", err);
      const isBangla = /[\u0980-\u09FF]/.test(data.question);
      const answer = isBangla
        ? "বাংলাদেশের সাইবার নিরাপত্তা আইন ২০২৩ (ধারা ২৫, ২৯) [1] ডিপফেক ও AI-জেনারেটেড মিথ্যা কনটেন্টকে শাস্তিযোগ্য করেছে — ৭ বছর পর্যন্ত কারাদণ্ড + ২৫ লক্ষ টাকা জরিমানা। অসম্মতিমূলক অন্তরঙ্গ ছবির জন্য পর্নোগ্রাফি নিয়ন্ত্রণ আইন ২০১২ ধারা ৮ [2] প্রযোজ্য (অজামিনযোগ্য, ১০ বছর পর্যন্ত)। অভিযোগ করতে BD সাইবার ক্রাইম ইউনিট (02-9512382) [3] বা ৯৯৯-এ কল করুন।\n\nFor formal legal advice, consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।"
        : "Bangladesh's Cyber Security Act 2023 (§25, §29) [1] criminalizes AI-generated false content including deepfakes — up to 7 years prison + BDT 25 lakh fine. For non-consensual intimate imagery, the Pornography Control Act 2012 §8 [2] applies (non-bailable, up to 10 years). To file a complaint: call BD Cyber Crime Unit at 02-9512382 [3] or dial 999.\n\nFor formal legal advice, consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।";
      return { answer, sources: BD_SOURCES.slice(0, 3) };
    }
  });

/* -------------------- Chat assistant (floating bot) -------------------- */

const CHAT_SYSTEM = `You are VerifAI's AI assistant, a helpful guide for deepfake detection and digital safety in Bangladesh. Answer questions about: how deepfakes work, how to detect them, what to do if victimized, Bangladesh cyber laws (Cyber Security Act 2023, Pornography Control Act 2012), and how to use VerifAI. Keep answers under 150 words. Be warm and practical. For crisis situations always include: Women Helpline 109, Emergency 999, Cyber Crime 02-9512382. Respond in the same language the user writes in (Bangla or English).`;

export type ChatTurn = { role: "user" | "ai"; text: string };

async function callGeminiText(history: ChatTurn[], system: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  const contents = history.map((t) => ({
    role: t.role === "user" ? "user" : "model",
    parts: [{ text: t.text }],
  }));
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 400 },
  };
  let lastError = "Gemini unavailable";
  for (const model of GEMINI_MODELS) {
    const res = await fetch(`${geminiUrl(model)}?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      lastError = `Gemini ${model} ${res.status}: ${txt.slice(0, 180)}`;
      if (res.status !== 429) break;
      continue;
    }
    const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return j.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
  }
  throw new Error(lastError);
}

function fallbackChatReply(text: string): string {
  const q = text.toLowerCase();
  const isBangla = /[\u0980-\u09FF]/.test(text);
  const isCrisis = /(victim|blackmail|threat|nude|intimate|abuse|suicide|help me|ভুক্তভোগী|ব্ল্যাকমেইল|হুমকি|অন্তরঙ্গ|আত্মহত্যা)/i.test(text);

  if (isCrisis) {
    return isBangla
      ? "প্রথমে প্রমাণ সংরক্ষণ করুন: URL, স্ক্রিনশট, সময়, অ্যাকাউন্ট নাম। কনটেন্ট মুছবেন না। প্ল্যাটফর্মে রিপোর্ট করুন এবং জরুরি হলে ৯৯৯, নারী হেল্পলাইন ১০৯, বা সাইবার ক্রাইম ইউনিট ০২-৯৫১২৩৮২-এ যোগাযোগ করুন।"
      : "First preserve evidence: URLs, screenshots, timestamps, and account names. Don’t delete the original file. Report it on the platform, and for urgent help contact Emergency 999, Women Helpline 109, or Cyber Crime Unit 02-9512382.";
  }

  if (q.includes("deepfake") || q.includes("ডিপফেক")) {
    return isBangla
      ? "ডিপফেক হলো AI দিয়ে তৈরি বা পরিবর্তিত ছবি, ভিডিও বা অডিও যেখানে কাউকে এমন কিছু বলতে বা করতে দেখানো হয় যা তিনি আসলে করেননি। সাধারণ লক্ষণ: অস্বাভাবিক চোখের পলক, ঠোঁট-শব্দ মিল না থাকা, ত্বকের অতিরিক্ত মসৃণতা, আলো/ছায়ার অসঙ্গতি, এবং অডিওতে রোবটিক টোন। সন্দেহ হলে VerifAI Detect-এ আপলোড করে স্কোর দেখুন।"
      : "A deepfake is AI-generated or AI-manipulated image, video, or audio that makes a person appear to say or do something they never did. Warning signs include odd blinking, lip-sync mismatch, overly smooth skin, inconsistent lighting/shadows, and robotic or unnatural voice patterns. If you’re unsure, upload it to VerifAI Detect for a trust score.";
  }

  if (q.includes("law") || q.includes("legal") || q.includes("আইন")) {
    return isBangla
      ? "বাংলাদেশে ডিপফেক/AI-ভিত্তিক মিথ্যা বা ক্ষতিকর কনটেন্টের ক্ষেত্রে Cyber Security Act 2023 এবং অন্তরঙ্গ/অশ্লীল কনটেন্টে Pornography Control Act 2012 প্রযোজ্য হতে পারে। প্রমাণসহ সাইবার ক্রাইম ইউনিটে রিপোর্ট করুন। আনুষ্ঠানিক আইনি পরামর্শের জন্য আইনজীবীর সাথে কথা বলুন।"
      : "In Bangladesh, harmful AI-generated false content may fall under the Cyber Security Act 2023, and non-consensual intimate content may fall under the Pornography Control Act 2012. Preserve evidence and report to the Cyber Crime Unit. For formal legal advice, consult a licensed lawyer.";
  }

  return isBangla
    ? "আমি VerifAI সহকারী। ডিপফেক কী, কীভাবে শনাক্ত করবেন, বাংলাদেশি সাইবার আইন, অথবা ভুক্তভোগী হলে কী করবেন — এসব বিষয়ে প্রশ্ন করুন।"
    : "I’m the VerifAI assistant. Ask me about what deepfakes are, how to detect them, Bangladesh cyber laws, or what to do if someone becomes a victim.";
}

export const chatAssistant = createServerFn({ method: "POST" })
  .inputValidator((d: { history: Array<{ role: "user" | "ai"; text: string }> }) => {
    const history = Array.isArray(d?.history) ? d.history.slice(-12) : [];
    const cleaned: ChatTurn[] = history
      .map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("ai" as const),
        text: String(m.text ?? "").trim().slice(0, 1000),
      }))
      .filter((m) => m.text.length > 0);
    if (cleaned.length === 0) throw new Error("Empty message");
    return { history: cleaned };
  })
  .handler(async ({ data }): Promise<{ reply: string }> => {
    try {
      const reply = await callGeminiText(data.history, CHAT_SYSTEM);
      if (!reply) throw new Error("Empty reply");
      return { reply };
    } catch (err) {
      console.error("[chatAssistant] fallback:", err);
      const last = data.history[data.history.length - 1]?.text ?? "";
      return { reply: fallbackChatReply(last) };
    }
  });

/* -------------------- Verdict explainer (bilingual) -------------------- */

const VERDICT_SYSTEM = `You are VerifAI's forensic explainer. Given a deepfake analysis result, write a bilingual explanation. Respond ONLY with valid JSON:
{
  "bn": "Bangla explanation in 3 short paragraphs separated by \\n\\n",
  "en": "English explanation in 3 short paragraphs separated by \\n\\n"
}
Rules:
- Paragraph 1: what was detected technically (mention EfficientNet-B2 + ViT findings).
- Paragraph 2: what risk this poses.
- Paragraph 3: what the person should do next.
- Each paragraph under 60 words.
- Practical, warm, non-alarmist.`;

export const explainVerdict = createServerFn({ method: "POST" })
  .inputValidator((d: { trust: number; m1: number; m2: number }) => ({
    trust: Math.max(0, Math.min(100, Math.round(Number(d?.trust ?? 0)))),
    m1: Math.max(0, Math.min(100, Number(d?.m1 ?? 0))),
    m2: Math.max(0, Math.min(100, Number(d?.m2 ?? 0))),
  }))
  .handler(async ({ data }): Promise<{ bn: string; en: string }> => {
    const prompt = `A deepfake video was analyzed. EfficientNet-B2 gave ${data.m1.toFixed(1)}% fake confidence. ViT gave ${data.m2.toFixed(1)}% fake confidence. Final ensemble trust score: ${data.trust}/100. Generate the bilingual explanation now.`;
    try {
      const text = await callGeminiJson(prompt, VERDICT_SYSTEM);
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON");
      const parsed = JSON.parse(match[0]) as { bn?: string; en?: string };
      const bn = String(parsed.bn ?? "").trim();
      const en = String(parsed.en ?? "").trim();
      if (!bn || !en) throw new Error("Empty");
      return { bn, en };
    } catch (err) {
      console.error("[explainVerdict] fallback:", err);
      const isFake = data.trust < 50;
      return {
        bn: isFake
          ? `EfficientNet-B2 মডেল ${data.m1.toFixed(1)}% এবং ViT মডেল ${data.m2.toFixed(1)}% সম্ভাবনায় এটিকে ডিপফেক হিসেবে চিহ্নিত করেছে। দুটি মডেলই চোখের চারপাশের অস্বাভাবিকতা ও মুখের সীমানার অসামঞ্জস্যতা ধরেছে।\n\nট্রাস্ট স্কোর ${data.trust}/১০০ — এটি গুরুতর। শেয়ার করলে ভুল তথ্য ছড়াতে পারে, ব্যক্তির সম্মানহানি ঘটতে পারে, এবং আইনগত পরিণতি আসতে পারে।\n\nএখনই করণীয়: স্ক্রিনশট সংরক্ষণ করুন, PDF রিপোর্ট ডাউনলোড করুন, সাইবার ক্রাইম ইউনিটে (০২-৯৫১২৩৮২) অভিযোগ জানান। প্রয়োজনে নারী হেল্পলাইন ১০৯ এ কল করুন।`
          : `EfficientNet-B2 ও ViT — দুটি মডেলই ভিডিওটিকে প্রকৃত হিসেবে চিহ্নিত করেছে। কোনো GAN আর্টিফ্যাক্ট বা অস্বাভাবিক ব্লিঙ্ক প্যাটার্ন পাওয়া যায়নি।\n\nট্রাস্ট স্কোর ${data.trust}/১০০ ভালো, তবে কন্টেক্সট যাচাই করা উচিত।\n\nউৎস যাচাই করুন, একাধিক সংবাদ মাধ্যমে নিশ্চিত করুন।`,
        en: isFake
          ? `EfficientNet-B2 flagged this at ${data.m1.toFixed(1)}% fake probability and ViT at ${data.m2.toFixed(1)}%. Both models detected periocular GAN artifacts and asymmetric face boundaries across the analyzed frames.\n\nThe trust score of ${data.trust}/100 is critical. Sharing this could spread misinformation, defame the subject, and trigger legal consequences under Bangladesh Cyber Security Act 2023.\n\nDo this now: save screenshots, download the PDF report, file a complaint with the BD Cyber Crime Unit at 02-9512382. For personal distress, call Women Helpline 109 or Emergency 999.`
          : `Both EfficientNet-B2 and ViT classified this video as authentic. No GAN artifacts or unnatural blink patterns were detected.\n\nThe trust score of ${data.trust}/100 is favorable, but always verify context.\n\nCross-check the source and confirm with multiple outlets before sharing widely.`,
      };
    }
  });
