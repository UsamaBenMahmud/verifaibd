// Server fns calling Google Gemini for victim guidance and law explanations.
// Falls back to a deterministic local template if the API key is missing or fails.
import { createServerFn } from "@tanstack/react-start";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

export type GuidanceContact = { name: string; number: string; note?: string };
export type Guidance = {
  immediate_steps: string[];
  legal_options: string[];
  contacts: GuidanceContact[];
  evidence_tips: string[];
};

const VICTIM_PROMPT = `You are VerifAI's victim support assistant for deepfake abuse cases in Bangladesh and globally. When someone describes their situation, respond ONLY in this exact JSON format (no markdown, no commentary):
{
  "immediate_steps": ["step 1", "step 2", "step 3", "step 4"],
  "legal_options": ["law reference 1", "law reference 2"],
  "contacts": [{"name": "name", "number": "number", "note": "note"}],
  "evidence_tips": ["tip 1", "tip 2", "tip 3"]
}
For Bangladesh: reference Cyber Security Act 2023 (§25, §29), Pornography Control Act 2012 (§8), PDPA Draft 2023. Always include contacts: Women Helpline 109, Emergency 999, Cyber Crime Unit 02-9512382. Be warm, practical, and clear. Maximum 300 words total across all sections. If user describes extreme distress, add a mental health note as the LAST evidence_tip: "You are not alone. Deepfake abuse is a crime, not your fault."`;

const LAW_PROMPT = `You are a legal explainer for VerifAI. Explain Bangladesh cyber laws (Cyber Security Act 2023, Pornography Control Act 2012, PDPA Draft 2023) in simple language a non-lawyer can understand. Maximum 150 words. Detect if question is in Bangla — if so, answer in Bangla. Always end with: "For formal legal advice, please consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।"`;

function fallbackGuidance(country: string): Guidance {
  const isBD = country.toLowerCase().includes("bangla") || country === "BD";
  return {
    immediate_steps: [
      "Take screenshots and screen recordings of every place the content appears — URLs, timestamps, accounts.",
      "Do NOT delete the content from your device; preserve the original copy for forensics.",
      "Run the video through VerifAI to generate a forensic trust score and PDF report.",
      isBD ? "Call Bangladesh Cyber Crime Unit (02-9512382) or National Emergency 999." : "Contact your local cyber-crime unit or law enforcement.",
      "Request platform takedown via the official report form for each platform.",
    ],
    legal_options: isBD
      ? ["Cyber Security Act 2023 §25 & §29 — up to 7 years + BDT 25 lakh fine", "Pornography Control Act 2012 §8 — non-bailable, up to 10 years for NCII"]
      : ["Local equivalents of Online Safety / Cyber Crime laws", "Civil action for defamation and IP/likeness violation"],
    contacts: isBD
      ? [
          { name: "Women Helpline", number: "109", note: "24/7 free crisis line" },
          { name: "National Emergency", number: "999", note: "Immediate police/medical" },
          { name: "Cyber Crime Unit", number: "02-9512382", note: "BD Police digital forensics" },
        ]
      : [
          { name: "Local Emergency", number: "Dial local emergency", note: "Immediate help" },
        ],
    evidence_tips: [
      "Save URL + screenshot + timestamp for every copy of the content you find.",
      "Use 'View source' or browser inspect to capture the page HTML before takedown.",
      "Note witnesses, dates, and any messages or threats received with the content.",
      "You are not alone. Deepfake abuse is a crime, not your fault.",
    ],
  };
}

async function callGemini(userPrompt: string, system: string, jsonMode: boolean): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 800,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };
  const res = await fetch(`${GEMINI_URL}?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Gemini ${res.status}: ${txt.slice(0, 200)}`);
  }
  const j = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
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
      const text = await callGemini(userPrompt, VICTIM_PROMPT, true);
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON in Gemini response");
      const parsed = JSON.parse(match[0]) as Partial<Guidance>;
      const fb = fallbackGuidance(data.country);
      return {
        immediate_steps: Array.isArray(parsed.immediate_steps) && parsed.immediate_steps.length > 0 ? parsed.immediate_steps.slice(0, 6).map(String) : fb.immediate_steps,
        legal_options: Array.isArray(parsed.legal_options) && parsed.legal_options.length > 0 ? parsed.legal_options.slice(0, 4).map(String) : fb.legal_options,
        contacts: Array.isArray(parsed.contacts) && parsed.contacts.length > 0 ? parsed.contacts.slice(0, 5).map((c) => ({ name: String(c.name ?? "Contact"), number: String(c.number ?? ""), note: c.note ? String(c.note) : undefined })) : fb.contacts,
        evidence_tips: Array.isArray(parsed.evidence_tips) && parsed.evidence_tips.length > 0 ? parsed.evidence_tips.slice(0, 5).map(String) : fb.evidence_tips,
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
  .handler(async ({ data }): Promise<{ answer: string }> => {
    try {
      const text = await callGemini(data.question, LAW_PROMPT, false);
      const trimmed = text.trim();
      if (!trimmed) throw new Error("Empty Gemini response");
      return { answer: trimmed };
    } catch (err) {
      console.error("[explainLaw] fallback:", err);
      const isBangla = /[\u0980-\u09FF]/.test(data.question);
      const fb = isBangla
        ? "বাংলাদেশের সাইবার নিরাপত্তা আইন ২০২৩ (ধারা ২৫, ২৯) ডিপফেক ও AI-জেনারেটেড মিথ্যা কনটেন্ট শাস্তিযোগ্য করেছে — ৭ বছর পর্যন্ত কারাদণ্ড + ২৫ লক্ষ টাকা জরিমানা। অসম্মতিমূলক অন্তরঙ্গ ছবির জন্য পর্নোগ্রাফি নিয়ন্ত্রণ আইন ২০১২ ধারা ৮ প্রযোজ্য। অভিযোগ করতে BD সাইবার ক্রাইম ইউনিট (02-9512382) বা ৯৯৯-এ কল করুন।\n\nFor formal legal advice, please consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।"
        : "Bangladesh's Cyber Security Act 2023 (§25, §29) criminalizes AI-generated false content including deepfakes — up to 7 years prison + BDT 25 lakh fine. For non-consensual intimate imagery, the Pornography Control Act 2012 §8 applies (non-bailable, up to 10 years). To file: call BD Cyber Crime Unit at 02-9512382 or dial 999.\n\nFor formal legal advice, please consult a licensed lawyer. আনুষ্ঠানিক আইনি পরামর্শের জন্য একজন লাইসেন্সপ্রাপ্ত আইনজীবীর সাথে পরামর্শ করুন।";
      return { answer: fb };
    }
  });
