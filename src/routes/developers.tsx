import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Copy, KeyRound, Loader2 } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead, ogFor } from "@/lib/seo";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { listApiKeys, createApiKey, revokeApiKey } from "@/lib/trust.functions";
import { LIVE_LIMIT_PER_HOUR, SANDBOX_LIMIT_PER_HOUR, SANDBOX_KEY_TTL_MINUTES, MAX_MB, WEB_MAX_SECONDS } from "@/lib/apiLimits";

export const Route = createFileRoute("/developers")({
  staticData: { sitemap: true },
  head: () => pageHead("Developers | VerifAI API", "POST /v1/analyze returns a verdict, score and signed receipt. API keys, rate limits, code samples and a sandbox.", "/developers", ogFor("developers")),
  component: Developers,
});

const SAMPLE = `{
  "verdict": "REAL",
  "score": 0.2535,
  "model_version": "aahsann/verifai-deepfake-detector",
  "receipt_id": "3f0c…",
  "receipt_url": "https://verifaibd.lovable.app/report/3f0c…",
  "report": {
    "verdict": "real",
    "score": 0.2535,
    "model_version": "aahsann/verifai-deepfake-detector",
    "frames_analyzed": 50,
    "processing_ms": 9120
  }
}
// Optional report fields (frames_analyzed, duration_s, fps, resolution,
// frame_scores, signals) appear only when the model returns them.
// "verdict" in the top level is the signed binary label; report.verdict
// adds "uncertain" for fake probabilities between 0.4 and 0.6.`;

function Code({ children }: { children: string }) {
  return (
    <div className="relative min-w-0">
      <pre className="rounded-lg bg-muted p-4 text-xs font-mono overflow-x-auto">{children}</pre>
      <button aria-label="Copy" onClick={() => navigator.clipboard.writeText(children).then(() => toast.success("Copied"))} className="absolute top-2 right-2 p-1.5 rounded hover:bg-background/50"><Copy className="h-3.5 w-3.5" /></button>
    </div>
  );
}

function Developers() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [origin, setOrigin] = useState("https://verifaibd.lovable.app");
  useEffect(() => setOrigin(window.location.origin), []);
  const [tab, setTab] = useState<"curl" | "js" | "py">("curl");
  const samples = {
    curl: `curl -X POST ${origin}/v1/analyze \\\n  -H "x-api-key: YOUR_KEY" \\\n  -F "file=@video.mp4"`,
    js: `const fd = new FormData();\nfd.append("file", fileInput.files[0]);\nconst res = await fetch("${origin}/v1/analyze", {\n  method: "POST",\n  headers: { "x-api-key": "YOUR_KEY" },\n  body: fd,\n});\nconsole.log(await res.json());`,
    py: `import requests\nr = requests.post(\n    "${origin}/v1/analyze",\n    headers={"x-api-key": "YOUR_KEY"},\n    files={"file": open("video.mp4", "rb")},\n)\nprint(r.json())`,
  };

  return (
    <div>
      <PageHeader eyebrow={L("Developers", "ডেভেলপার")} title="POST /v1/analyze" intro={L("Send a video, get a verdict, score and a signed receipt. The media is deleted after analysis.", "ভিডিও পাঠান, ফলাফল, স্কোর ও স্বাক্ষরিত রসিদ পান। বিশ্লেষণের পর মিডিয়া মুছে ফেলা হয়।")} />
      <Section title={L("Quick start", "দ্রুত শুরু")}>
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          <div className="surface rounded-2xl p-6 min-w-0">
            <div role="tablist" className="flex gap-2 mb-3">
              {(["curl", "js", "py"] as const).map((k) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-xl px-3 py-1 text-xs font-mono ${tab === k ? "bg-primary text-primary-foreground" : "border border-[color:var(--border)]"}`}>{k === "js" ? "JavaScript" : k === "py" ? "Python" : "curl"}</button>
              ))}
            </div>
            <Code>{samples[tab]}</Code>
          </div>
          <div className="surface rounded-2xl p-6 min-w-0">
            <h3 className="font-semibold mb-3">{L("Sample response", "নমুনা উত্তর")}</h3>
            <Code>{SAMPLE}</Code>
            <ul className="mt-4 text-sm text-muted-foreground space-y-1 list-disc pl-5">
              <li>{L("Header", "হেডার")}: <code>x-api-key</code>. {L("Body: multipart field", "বডি: মাল্টিপার্ট ফিল্ড")} <code>file</code> (MP4/MOV/WebM, ≤ {MAX_MB} MB, ≤ {WEB_MAX_SECONDS} s).</li>
              <li>{L(`Rate limit: ${LIVE_LIMIT_PER_HOUR} requests per hour per key (429 when exceeded).`, `রেট লিমিট: প্রতি কী-তে ঘণ্টায় ${LIVE_LIMIT_PER_HOUR}টি অনুরোধ (বেশি হলে 429)।`)}</li>
              <li><code>score</code> = {L("fake probability, 0 to 1.", "ভুয়া সম্ভাবনা, ০ থেকে ১।")}</li>
            </ul>
          </div>
        </div>
      </Section>
      <Section title={L("Try it", "চেষ্টা করুন")}>
        <Sandbox />
      </Section>
      <Section title={L("Your API keys", "আপনার API কী")}>
        <Console />
      </Section>
    </div>
  );
}

function Sandbox() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState("");
  const [sbx, setSbx] = useState<{ key: string; expires_at: string } | null>(null);
  const getKey = async () => {
    if (sbx && new Date(sbx.expires_at).getTime() > Date.now() + 60_000) return sbx.key;
    const r = await fetch("/api/sandbox-key", { method: "POST" });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "Could not create sandbox key");
    setSbx(j);
    return j.key as string;
  };
  const run = async () => {
    if (!file) return;
    setBusy(true); setOut("");
    try {
      const SANDBOX_KEY = await getKey();
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/v1/analyze", { method: "POST", headers: { "x-api-key": SANDBOX_KEY }, body: fd });
      setOut(`HTTP ${res.status}\n${await res.text()}`);
    } catch (e) { setOut(String(e)); }
    setBusy(false);
  };
  return (
    <div className="surface rounded-2xl p-6 space-y-4">
      <p className="text-sm text-muted-foreground">{L(`Creates a private test key just for you. It expires after ${SANDBOX_KEY_TTL_MINUTES} minutes and allows ${SANDBOX_LIMIT_PER_HOUR} requests per hour.`, `শুধু আপনার জন্য একটি টেস্ট কী তৈরি হয়। এটি ${SANDBOX_KEY_TTL_MINUTES} মিনিটে মেয়াদোত্তীর্ণ হয় এবং ঘণ্টায় ${SANDBOX_LIMIT_PER_HOUR}টি অনুরোধ দেয়।`)}{sbx && <> <code className="break-all">{sbx.key}</code> ({L("until", "পর্যন্ত")} {new Date(sbx.expires_at).toLocaleTimeString()})</>}</p>
      <div className="flex flex-wrap gap-3 items-center">
        <input type="file" accept="video/*" className="max-w-full text-sm" aria-label={L("Choose a video", "ভিডিও বাছুন")} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button onClick={run} disabled={!file || busy} className="rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {L("Send request", "অনুরোধ পাঠান")}
        </button>
      </div>
      {busy && <div className="skeleton h-24 w-full" />}
      {out && <pre className="rounded-lg bg-muted p-4 text-xs font-mono overflow-x-auto">{out}</pre>}
    </div>
  );
}

function Console() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="skeleton h-32 w-full" />;
  if (!session) return <SignIn />;
  return <Keys email={session.user.email ?? ""} />;
}

function SignIn() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) toast.error(error.message);
    } else {
      const { error } = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: `${window.location.origin}/developers` } });
      if (error) toast.error(error.message); else toast.success(L("Check your email to confirm your account.", "অ্যাকাউন্ট নিশ্চিত করতে ইমেইল দেখুন।"));
    }
    setBusy(false);
  };
  const google = async () => {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/developers` });
    if (r.error) toast.error(L("Google sign-in failed", "Google সাইন-ইন ব্যর্থ"));
  };
  const input = "w-full rounded-xl bg-muted border border-[color:var(--border)] px-3 py-2 text-sm mt-1";
  return (
    <div className="surface rounded-2xl p-6 max-w-md">
      <p className="text-sm text-muted-foreground">{L("Sign in to create API keys. The public demo needs no account.", "API কী তৈরি করতে সাইন ইন করুন। পাবলিক ডেমোতে অ্যাকাউন্ট লাগে না।")}</p>
      <button onClick={google} className="mt-4 w-full rounded-xl border border-[color:var(--border)] px-4 py-2 text-sm font-semibold">{L("Continue with Google", "Google দিয়ে চালিয়ে যান")}</button>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-sm">{L("Email", "ইমেইল")}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} /></label>
        <label className="block text-sm">{L("Password", "পাসওয়ার্ড")}<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className={input} /></label>
        <button disabled={busy} className="w-full rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold disabled:opacity-50">{mode === "in" ? L("Sign in", "সাইন ইন") : L("Create account", "অ্যাকাউন্ট তৈরি")}</button>
      </form>
      <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="mt-3 text-xs text-highlight hover:underline">{mode === "in" ? L("No account? Create one", "অ্যাকাউন্ট নেই? তৈরি করুন") : L("Have an account? Sign in", "অ্যাকাউন্ট আছে? সাইন ইন")}</button>
    </div>
  );
}

function Keys({ email }: { email: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const list = useServerFn(listApiKeys);
  const create = useServerFn(createApiKey);
  const revoke = useServerFn(revokeApiKey);
  const [keys, setKeys] = useState<Awaited<ReturnType<typeof listApiKeys>> | null>(null);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState("");
  const load = () => list().then(setKeys).catch(() => toast.error(L("Could not load keys", "কী লোড হয়নি")));
  useEffect(() => { load(); }, []);
  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r = await create({ data: { name: name || "My key" } }); setFresh(r.key); setName(""); load(); }
    catch { toast.error(L("Could not create key", "কী তৈরি হয়নি")); }
  };
  return (
    <div className="surface rounded-2xl p-6 space-y-4">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <span className="text-sm text-muted-foreground">{L("Signed in as", "সাইন ইন")} {email}</span>
        <button onClick={() => supabase.auth.signOut()} className="text-xs text-highlight hover:underline">{L("Sign out", "সাইন আউট")}</button>
      </div>
      <form onSubmit={onCreate} className="flex gap-2 flex-wrap">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={L("Key name", "কী-এর নাম")} aria-label={L("Key name", "কী-এর নাম")} className="flex-1 min-w-[200px] rounded-xl bg-muted border border-[color:var(--border)] px-3 py-2 text-sm" />
        <button className="rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold inline-flex items-center gap-2"><KeyRound className="h-4 w-4" /> {L("Create key", "কী তৈরি")}</button>
      </form>
      {fresh && (
        <div className="rounded-xl border border-primary/50 bg-primary/10 p-3 text-sm">
          <p>{L("Copy this key now — it won't be shown again.", "এখনই কপি করুন — আর দেখানো হবে না।")}</p>
          <Code>{fresh}</Code>
        </div>
      )}
      {keys === null ? <div className="skeleton h-16 w-full" /> : keys.length === 0 ? (
        <p className="text-sm text-muted-foreground">{L("No keys yet.", "এখনও কোনো কী নেই।")}</p>
      ) : (
        <ul className="divide-y divide-[color:var(--border)]">
          {keys.map((k) => (
            <li key={k.id} className="py-3 flex items-center justify-between gap-3 text-sm">
              <div><div className="font-medium">{k.name}</div><div className="font-mono text-xs text-muted-foreground">{k.key_prefix}… · {new Date(k.created_at).toLocaleDateString()}</div></div>
              {k.revoked_at ? <span className="text-xs text-muted-foreground">{L("Revoked", "বাতিল")}</span> : (
                <button onClick={async () => { await revoke({ data: { id: k.id } }); load(); }} className="text-xs text-fake hover:underline">{L("Revoke", "বাতিল করুন")}</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
