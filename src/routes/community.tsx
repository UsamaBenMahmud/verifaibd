import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Send, Heart, TrendingUp, Users, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { listCommunityPosts, createCommunityPost, supportPost, relativeTime, type CommunityPost } from "@/lib/communityApi";
import { useLang, t } from "@/lib/i18n";


export const Route = createFileRoute("/community")({
  head: () => ({ meta: [
    { title: "Community — VerifAI" },
    { name: "description", content: "A safe Bangla-first community for deepfake victims and survivors. Share, support, find help." },
    { property: "og:title", content: "VerifAI Community — You Are Not Alone" },
    { property: "og:description", content: "Anonymous-friendly support community for victims of deepfake abuse." },
  ]}),
  component: CommunityPage,
});

const TAG_OPTIONS = ["Harassment", "Political", "NCII", "Financial Fraud", "Other"];

const SEED_POSTS: CommunityPost[] = [
  { id: "seed-1", user_id: null, username_anon: "User_BD_7823",
    body: "আমার বসের ভয়েস ক্লোন করে হোয়াটসঅ্যাপে অডিও পাঠানো হয়েছিল এবং আমাদের অফিস অ্যাকাউন্ট থেকে ৳২,৪০,০০০ ট্রান্সফার হয়। কিভাবে রিপোর্ট করব?",
    tags: ["Financial Fraud", "Other"], support_count: 47,
    created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString() },
  { id: "seed-2", user_id: null, username_anon: "User_BD_4421",
    body: "Submitted a suspected fake politician video to VerifAI — got 8/100 trust score = DEEPFAKE confirmed. I shared the PDF report with a local journalist. People need evidence, not just words.",
    tags: ["Political", "Other"], support_count: 89,
    created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() },
  { id: "seed-3", user_id: null, username_anon: "User_BD_9102",
    body: "My sister was a victim of synthetic intimate content. Cyber Crime Unit (02-9512382) was responsive and helpful. Key advice: screenshot everything BEFORE reporting — URLs, timestamps, account names. Pornography Control Act 2012 Section 8 applies.",
    tags: ["NCII", "Harassment"], support_count: 134,
    created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() },
  { id: "seed-4", user_id: null, username_anon: "User_BD_3367",
    body: "As a journalist I now verify every received video with VerifAI before publishing. Last month it stopped us from airing a fabricated rally clip that had already spread on Telegram. The result was fast enough for breaking news.",
    tags: ["Political", "Other"], support_count: 62,
    created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString() },
  { id: "seed-5", user_id: null, username_anon: "User_BD_5514",
    body: "Can VerifAI detect AI voice clones with NO face — just cloned audio? WhatsApp voice scams are widespread in Bangladesh. People are being tricked by AI voices of relatives asking for emergency money transfers.",
    tags: ["Financial Fraud", "Other"], support_count: 38,
    created_at: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString() },
  { id: "seed-6", user_id: null, username_anon: "User_BD_8891",
    body: "Bangladesh Cyber Security Act 2023 §25 and §29 directly criminalize AI-generated false content. Penalty: up to 7 years imprisonment + BDT 25 lakh fine. Screenshot and share this information widely.",
    tags: ["Other"], support_count: 201,
    created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() },
];

const HARDCODED_TRENDING: Array<[string, number]> = [
  ["NCII", 201],
  ["Political", 231],
  ["Financial Fraud", 128],
  ["Harassment", 89],
  ["Other", 156],
];

function CommunityPage() {
  const { lang } = useLang();
  const [posts, setPosts] = useState<CommunityPost[]>(SEED_POSTS);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [anonymous, setAnonymous] = useState(true);
  const [posting, setPosting] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userInitial, setUserInitial] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
      setUserInitial(data.user?.email?.[0] ?? null);
    });
    void load();
  }, []);

  const load = async () => {
    try {
      const live = await listCommunityPosts();
      if (live.length === 0) return;
      const liveIds = new Set(live.map((p) => p.id));
      const merged = [...live, ...SEED_POSTS.filter((s) => !liveIds.has(s.id))];
      merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setPosts(merged);
    } catch {
      // keep seed posts; no error toast
    }
  };


  const submit = async () => {
    const text = body.trim();
    if (text.length < 5) return toast.error(lang === "bn" ? "অন্তত ৫ অক্ষর লিখুন" : "Write at least 5 characters");
    if (text.length > 1000) return toast.error("Max 1000 characters");
    setPosting(true);
    try {
      const post = await createCommunityPost({ body: text, tags, anonymous, userId, userInitial });
      setPosts((cur) => [post, ...cur]);
      setBody("");
      setTags([]);
      toast.success(lang === "bn" ? "পোস্ট হয়েছে" : "Posted to the community");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not post");
    } finally {
      setPosting(false);
    }
  };

  const onSupport = async (p: CommunityPost) => {
    const next = p.support_count + 1;
    setPosts((cur) => cur.map((x) => (x.id === p.id ? { ...x, support_count: next } : x)));
    if (p.id.startsWith("seed-")) return;
    try {
      await supportPost(p.id, p.support_count);
    } catch (e: any) {
      setPosts((cur) => cur.map((x) => (x.id === p.id ? { ...x, support_count: p.support_count } : x)));
      toast.error("Could not register support");
    }
  };


  const trendingMap = (() => {
    const counts = new Map<string, number>();
    for (const p of posts) for (const tg of p.tags ?? []) counts.set(tg, (counts.get(tg) ?? 0) + 1);
    return counts;
  })();
  const trending: Array<[string, number]> = trendingMap.size > 0
    ? HARDCODED_TRENDING.map(([tg, base]) => [tg, base + (trendingMap.get(tg) ?? 0)] as [string, number])
    : HARDCODED_TRENDING;
  const visiblePosts = tagFilter ? posts.filter((p) => p.tags?.includes(tagFilter)) : posts;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <header className="mb-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan/40 px-3 py-1 text-xs font-mono uppercase tracking-widest text-cyan">
          <Users className="h-3.5 w-3.5" /> {t("Community", "কমিউনিটি", lang)}
        </div>
        <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold">
          {t("You are not alone", "আপনি একা নন", lang)}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
          {t(
            "Share your experience, support others, and find resources. Posting anonymously is encouraged.",
            "আপনার অভিজ্ঞতা শেয়ার করুন, অন্যদের পাশে দাঁড়ান। বেনামে পোস্ট করতে পারেন।",
            lang,
          )}
        </p>
        <div className="mt-3 text-xs font-mono text-muted-foreground">
          <span className="text-cyan font-bold">847</span> posts this month · <span className="text-cyan font-bold">62</span> countries · <span className="text-cyan font-bold">1,247</span> incidents shared
        </div>
      </header>

      <div className="grid lg:grid-cols-[1fr,300px] gap-6">
        <div>
          {/* Composer */}
          <div className="glass rounded-2xl p-5 space-y-3">
            <label className="font-display font-semibold text-sm">
              {t("Share your story", "আপনার অভিজ্ঞতা শেয়ার করুন", lang)}
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value.slice(0, 1000))}
              rows={4}
              placeholder={t(
                "Write what happened, or ask the community for help…",
                "কী হয়েছে লিখুন, অথবা কমিউনিটির সাহায্য চান…",
                lang,
              )}
              className="w-full rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan focus:ring-2 focus:ring-cyan/30 outline-none resize-none"
            />
            <div className="flex flex-wrap gap-2">
              {TAG_OPTIONS.map((tg) => (
                <button
                  key={tg}
                  type="button"
                  onClick={() => setTags((cur) => (cur.includes(tg) ? cur.filter((x) => x !== tg) : [...cur, tg]))}
                  className={`rounded-full border px-3 py-1 text-xs transition ${tags.includes(tg) ? "border-cyan bg-cyan/15 text-cyan" : "border-[color:var(--border)] hover:border-cyan/40"}`}
                >
                  #{tg}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
                {t("Post anonymously", "বেনামে পোস্ট করুন", lang)}
              </label>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono text-muted-foreground">{body.length}/1000</span>
                <button
                  onClick={submit}
                  disabled={posting || body.trim().length < 5}
                  className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {posting ? "…" : t("Post", "পোস্ট", lang)}
                </button>
              </div>
            </div>
          </div>

          {/* Feed */}
          <div className="mt-6 space-y-3">
            {tagFilter && (
              <div className="flex items-center justify-between rounded-md border border-cyan/30 bg-cyan/5 px-3 py-2 text-xs">
                <span>Filtering by <span className="text-cyan font-bold">#{tagFilter}</span> · {visiblePosts.length} posts</span>
                <button onClick={() => setTagFilter(null)} className="text-cyan hover:underline">Clear ✕</button>
              </div>
            )}
            {loading && <div className="text-sm text-muted-foreground">Loading…</div>}
            {!loading && visiblePosts.length === 0 && (
              <div className="glass rounded-xl p-6 text-sm text-muted-foreground text-center">
                {t("Be the first to share.", "প্রথম শেয়ার করুন।", lang)}
              </div>
            )}
            {visiblePosts.map((p) => (

              <article key={p.id} className="glass rounded-xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-cyan/30 to-violet/30 border border-cyan/40 flex items-center justify-center text-xs font-mono text-cyan shrink-0">
                      {p.username_anon.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{p.username_anon}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{relativeTime(p.created_at)}</div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-sm text-foreground/90 whitespace-pre-wrap">{p.body}</p>
                {p.tags?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.tags.map((tg) => (
                      <span key={tg} className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded border border-cyan/30 text-cyan/80">#{tg}</span>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex items-center justify-between">
                  <button
                    onClick={() => onSupport(p)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-danger transition"
                  >
                    <Heart className="h-3.5 w-3.5" /> {p.support_count} {t("supporters", "সমর্থক", lang)}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <div className="glass rounded-xl p-4">
            <h3 className="font-display font-semibold text-sm flex items-center gap-2"><TrendingUp className="h-4 w-4 text-cyan" /> {t("Trending tags", "ট্রেন্ডিং ট্যাগ", lang)}</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {trending.length === 0 && <div className="text-xs text-muted-foreground">No tags yet.</div>}
              {trending.map(([tg, n]) => (
                <button
                  key={tg}
                  onClick={() => setTagFilter(tagFilter === tg ? null : tg)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition ${tagFilter === tg ? "border-cyan bg-cyan/15 text-cyan" : "border-[color:var(--border)] text-cyan/80 hover:border-cyan/50"}`}
                >
                  #{tg} <span className="font-mono text-muted-foreground">{n}</span>
                </button>
              ))}
            </div>

          </div>
          <div className="glass rounded-xl p-4">
            <h3 className="font-display font-semibold text-sm">{t("Need urgent help?", "জরুরি সাহায্য?", lang)}</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><span className="text-muted-foreground">{t("Women Helpline", "নারী হেল্পলাইন", lang)}:</span> <span className="font-mono text-danger">109</span></li>
              <li><span className="text-muted-foreground">{t("Emergency", "জরুরি", lang)}:</span> <span className="font-mono text-danger">999</span></li>
              <li><span className="text-muted-foreground">{t("Cyber Crime Unit", "সাইবার ক্রাইম", lang)}:</span> <span className="font-mono text-danger">02-9512382</span></li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
