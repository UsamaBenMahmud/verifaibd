import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Coins,
  Cpu,
  Film,
  Image as ImageIcon,
  Loader2,
  PanelRightOpen,
  RotateCcw,
  Send,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { Planned } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CHAT_PRICING_POLICY, demoCreditLedgerAdapter } from "@/lib/chat/creditsArchitecture";
import { resolveChatLanguage } from "@/lib/chat/language";
import { CHAT_TOOL_REGISTRY } from "@/lib/chat/tools";
import type {
  ChatApiResponse,
  ChatHistoryItem,
  ChatImageAnalysisPayload,
  ChatLanguage,
  ChatLanguagePreference,
  ChatSessionContext,
  ChatToolCallRecord,
  ChatToolResult,
  ChatVideoAnalysisPayload,
} from "@/lib/chat/types";
import { HF_SPACE_ID } from "@/lib/links";
import { ChatImageReportCard } from "./ChatImageReportCard";
import { ChatImageUploader } from "./ChatImageUploader";
import { ChatReportCard } from "./ChatReportCard";
import { ChatVideoUploader } from "./ChatVideoUploader";
import { ChatVideoTimelineCard } from "./ChatVideoTimelineCard";
import {
  buildVideoTemporalTimeline,
  type ExplainableVideoAnalysis,
  type VideoTemporalTimeline,
} from "@/lib/chat/videoTemporal";

type ChatMessageItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  lang: ChatLanguage;
  toolCalls?: ChatToolCallRecord[];
  toolResults?: ChatToolResult[];
  videoReport?: {
    payload: ChatVideoAnalysisPayload;
    fileName: string;
    videoUrl?: string;
    timeline?: VideoTemporalTimeline;
    explainable?: ExplainableVideoAnalysis;
  };
  imageReport?: { payload: ChatImageAnalysisPayload; fileName: string; previewUrl?: string };
  retryText?: string;
};

type StoredSession = {
  messages: ChatMessageItem[];
  ordinaryMessages: number;
  taskCredits: number;
  langPref: ChatLanguagePreference;
  sessionContext: ChatSessionContext;
};

const SESSION_STORAGE_KEY = "verifai_chat_demo_session_v1";

const STARTER_PROMPTS: Array<{ label: string; prompt: string }> = [
  { label: "Check Video (EN)", prompt: "Check if a video is deepfake" },
  { label: "Check Photo (EN)", prompt: "Check if this photo is AI generated" },
  { label: "ভিডিও যাচাই (বাংলা)", prompt: "এই ভিডিওটি কি ডিপফেক? যাচাই করতে চাই" },
  { label: "Banglish Check", prompt: "ei video ta fake naki asol check koro" },
  { label: "HF Model Status", prompt: "Is the Hugging Face detector online right now?" },
  { label: "Credit Quote", prompt: "How many credits for a 1080p 20s video?" },
];

function createWelcomeMessage(): ChatMessageItem {
  return {
    id: "welcome",
    role: "assistant",
    lang: "en",
    text: "Welcome to VerifAI Chat! Talk to me in English, বাংলা, or Banglish. Ask me to verify a video (using our Hugging Face model), check live Space status, or estimate task credits. Local demo mode is active — no database auth or real credit deductions yet.",
    toolResults: [
      {
        kind: "navigation_links",
        links: [
          { to: "/analyze", label_en: "Classic Analyzer", label_bn: "ক্লাসিক বিশ্লেষক" },
          { to: "/pricing", label_en: "Pricing Rules", label_bn: "মূল্য নীতি" },
          { to: "/model", label_en: "Model Card", label_bn: "মডেল কার্ড" },
        ],
      },
    ],
  };
}

function SidebarContent({
  ordinaryMessages,
  taskCredits,
  hfStatus,
}: {
  ordinaryMessages: number;
  taskCredits: number;
  hfStatus: "online" | "waking" | "offline" | "checking";
}) {
  const creditSummary = useMemo(
    () => demoCreditLedgerAdapter.summarizeSession({ ordinaryMessages, taskCredits }),
    [ordinaryMessages, taskCredits],
  );
  const progressPct =
    creditSummary.ordinaryMessages === 0
      ? 0
      : ((creditSummary.ordinaryMessages % creditSummary.bundleSize || creditSummary.bundleSize) /
          creditSummary.bundleSize) *
        100;

  return (
    <div className="space-y-4">
      <div className="surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-semibold">
            <Coins className="h-4 w-4 text-highlight" aria-hidden />
            <span>Credit Architecture</span>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-highlight/40 bg-highlight/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-highlight">
            Demo Preview
          </span>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Ordinary chat: <strong className="text-foreground">2 credits / 10 messages</strong>. Video
          checks use website task pricing (<code className="font-mono">pricingEngine</code>).{" "}
          <strong className="text-foreground">0 real credits</strong> deducted until DB auth is
          connected.
        </p>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-muted-foreground">Ordinary messages</span>
            <span>
              {creditSummary.ordinaryMessages} ({creditSummary.ordinaryMessageCredits} preview cr)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono text-muted-foreground">
            <span>
              {creditSummary.remainingInCurrentBundle} left in current{" "}
              {CHAT_PRICING_POLICY.ordinaryBundleSize}-msg block
            </span>
            <span>Task preview: {creditSummary.taskCredits} cr</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-background/50 px-3 py-2 flex items-center justify-between text-xs font-mono">
          <span className="text-muted-foreground">Total preview / Real</span>
          <span>
            {creditSummary.totalPreviewCredits} cr /{" "}
            <strong className="text-real">0 deducted</strong>
          </span>
        </div>
      </div>

      <div className="surface rounded-2xl p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-sm font-semibold">
            <Cpu className="h-4 w-4 text-cyan" aria-hidden />
            <span>Live Inference Engine</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono">
            <span
              className={`h-2 w-2 rounded-full ${
                hfStatus === "online"
                  ? "bg-real"
                  : hfStatus === "waking"
                    ? "bg-uncertain animate-pulse"
                    : hfStatus === "checking"
                      ? "bg-muted-foreground animate-pulse"
                      : "bg-fake"
              }`}
            />
            {hfStatus}
          </span>
        </div>
        <p className="text-xs font-mono text-cyan break-all">{HF_SPACE_ID}</p>
        <p className="text-[11px] text-muted-foreground">
          Runs VerifAI&apos;s Hugging Face Space in memory. Kaggle showcase model is never used for
          live detection.
        </p>
      </div>

      <div className="surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 font-display text-sm font-semibold">
          <Wrench className="h-4 w-4 text-cyan" aria-hidden />
          <span>Tool Architecture</span>
        </div>
        <div className="space-y-2">
          {CHAT_TOOL_REGISTRY.map((tool) => (
            <div
              key={tool.id}
              className="rounded-xl border border-border bg-background/40 px-3 py-2 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">{tool.title.en}</span>
                {tool.status === "planned" ? (
                  <Planned />
                ) : (
                  <span className="rounded-full border border-real/40 bg-real/10 px-2 py-0.5 text-[10px] font-mono uppercase text-real">
                    Active
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">{tool.description.en}</p>
              <p className="text-[10px] font-mono text-muted-foreground/80">{tool.creditRule}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChatWorkspace() {
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => [createWelcomeMessage()]);
  const [input, setInput] = useState("");
  const [langPref, setLangPref] = useState<ChatLanguagePreference>("auto");
  const [sending, setSending] = useState(false);
  const [ordinaryMessages, setOrdinaryMessages] = useState(0);
  const [taskCredits, setTaskCredits] = useState(0);
  const [sessionContext, setSessionContext] = useState<ChatSessionContext>({});
  const [hydrated, setHydrated] = useState(false);
  const [hfStatus, setHfStatus] = useState<"online" | "waking" | "offline" | "checking">(
    "checking",
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredSession>;
        if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          setMessages(parsed.messages);
        }
        if (typeof parsed.ordinaryMessages === "number") {
          setOrdinaryMessages(parsed.ordinaryMessages);
        }
        if (typeof parsed.taskCredits === "number") {
          setTaskCredits(parsed.taskCredits);
        }
        if (parsed.langPref) {
          setLangPref(parsed.langPref);
        }
        if (parsed.sessionContext) {
          setSessionContext(parsed.sessionContext);
        }
      }
    } catch {
      // Ignore corrupt sessionStorage state
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: StoredSession = {
        messages: messages.slice(-40),
        ordinaryMessages,
        taskCredits,
        langPref,
        sessionContext,
      };
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, messages, ordinaryMessages, taskCredits, langPref, sessionContext]);

  useEffect(() => {
    fetch("/api/hf-status")
      .then((r) => r.json())
      .then((d: { status?: "online" | "waking" | "offline" }) => {
        if (d.status === "online" || d.status === "waking" || d.status === "offline") {
          setHfStatus(d.status);
        } else {
          setHfStatus("offline");
        }
      })
      .catch(() => setHfStatus("offline"));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;

    const detectedUserLang = resolveChatLanguage(
      text,
      langPref,
      sessionContext.lastLanguage ?? "en",
    );

    const userMsg: ChatMessageItem = {
      id: crypto.randomUUID(),
      role: "user",
      text,
      lang: detectedUserLang,
    };

    const historySnapshot: ChatHistoryItem[] = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 500),
      lang: m.lang,
      toolId: m.toolCalls?.[0]?.toolId,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          languagePreference: langPref,
          history: historySnapshot,
          sessionContext,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ChatApiResponse> & {
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error ?? `Request failed (${res.status})`);
      }

      if (data.creditType === "ordinary_message") {
        setOrdinaryMessages((n) => n + 1);
      }

      const quoteRes = data.toolResults?.find((r) => r.kind === "video_quote");
      setSessionContext((prev) => ({
        ...prev,
        lastLanguage: data.language ?? detectedUserLang,
        lastToolId: data.toolCalls?.[0]?.toolId ?? prev.lastToolId,
        lastQuote:
          quoteRes &&
          quoteRes.kind === "video_quote" &&
          quoteRes.ok &&
          quoteRes.credits !== undefined
            ? {
                height: quoteRes.height,
                seconds: quoteRes.seconds,
                credits: quoteRes.credits,
              }
            : prev.lastQuote,
      }));

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: data.reply!,
          lang: data.language ?? detectedUserLang,
          toolCalls: data.toolCalls,
          toolResults: data.toolResults,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: err instanceof Error ? err.message : "Could not process message.",
          lang: detectedUserLang,
          retryText: text,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleVideoResult = (
    payload: ChatVideoAnalysisPayload,
    fileName: string,
    uploaderLang: ChatLanguage,
    videoUrl?: string,
    explainable?: ExplainableVideoAnalysis,
  ) => {
    const timeline: VideoTemporalTimeline | undefined = undefined;
    setTaskCredits((n) => n + payload.credit_preview.estimated_credits);
    const activeLang = langPref === "auto" ? uploaderLang : langPref;
    setSessionContext((prev) => ({
      ...prev,
      lastLanguage: activeLang,
      lastToolId: "open_video_deepfake_uploader",
      lastVideoVerdict: payload.verdict,
      lastFakeProbability: payload.fake_probability,
      lastTrustScore: payload.trust_score,
    }));
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        lang: activeLang,
        text: payload.summary[activeLang],
        videoReport: { payload, fileName, videoUrl, timeline, explainable },
      },
    ]);
  };

  const handleImageResult = (
    payload: ChatImageAnalysisPayload,
    fileName: string,
    uploaderLang: ChatLanguage,
    previewUrl?: string,
  ) => {
    setTaskCredits((n) => n + (payload.credit_preview.estimated_credits ?? 0));
    const activeLang = langPref === "auto" ? uploaderLang : langPref;
    setSessionContext((prev) => ({
      ...prev,
      lastLanguage: activeLang,
      lastToolId: "analyze_image_forensics",
      lastImageAssessment: payload.authenticity_assessment,
      lastImageAiProbability: payload.ai_generated_probability,
      lastImageManipulationProbability: payload.manipulation_probability,
      lastImageFaceStatus: payload.face_manipulation_assessment?.status,
      lastImageModelId: payload.model_info?.model_id,
      lastImageInferenceStatus: payload.model_info?.inference_status,
    }));
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "assistant",
        lang: activeLang,
        text: payload.summary[activeLang],
        imageReport: { payload, fileName, previewUrl },
      },
    ]);
  };

  const resetChat = () => {
    setMessages([createWelcomeMessage()]);
    setOrdinaryMessages(0);
    setTaskCredits(0);
    setSessionContext({});
    setInput("");
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const isEmptyConversation = messages.length <= 1;

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-4 sm:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section
          aria-label="VerifAI AI Chat"
          className="lg:col-span-8 glass rounded-2xl border border-border flex flex-col h-[calc(100dvh-7.5rem)] min-h-[540px] max-h-[860px] overflow-hidden"
        >
          <header className="border-b border-border px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-bg-surface/60">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-cyan">
                <Sparkles className="h-4 w-4" aria-hidden />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-base font-bold leading-tight">VerifAI Chat</h1>
                  <span className="rounded-full border border-highlight/40 bg-highlight/10 px-2 py-0.5 text-[10px] font-mono text-highlight">
                    Local Demo · No DB Auth
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  English · বাংলা · Banglish · Deterministic Tool Router
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="chat-lang-pref" className="sr-only">
                Language mode
              </label>
              <select
                id="chat-lang-pref"
                value={langPref}
                onChange={(e) => setLangPref(e.target.value as ChatLanguagePreference)}
                className="rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-mono text-foreground"
              >
                <option value="auto">Auto (EN/বাং/Banglish)</option>
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
                <option value="banglish">Banglish</option>
              </select>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={resetChat}
                aria-label="Reset conversation"
                title="Reset conversation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>

              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="lg:hidden"
                    aria-label="Open credit preview and tools"
                  >
                    <PanelRightOpen className="h-3.5 w-3.5 mr-1" />
                    <span className="font-mono text-xs">Tools</span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="overflow-y-auto w-[90vw] sm:max-w-md">
                  <SheetHeader>
                    <SheetTitle>Credits &amp; Tools</SheetTitle>
                  </SheetHeader>
                  <div className="mt-4">
                    <SidebarContent
                      ordinaryMessages={ordinaryMessages}
                      taskCredits={taskCredits}
                      hfStatus={hfStatus}
                    />
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="h-8 w-8 shrink-0 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-cyan mt-0.5">
                      <Bot className="h-4 w-4" aria-hidden />
                    </div>
                  )}

                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "surface border border-border rounded-tl-sm"
                    } ${msg.lang === "bn" ? "font-bangla" : ""}`}
                  >
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {msg.toolCalls.map((tc) => (
                          <span
                            key={tc.toolId}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-background/60 px-2 py-0.5 text-[10px] font-mono text-muted-foreground"
                          >
                            <Wrench className="h-2.5 w-2.5 text-cyan" aria-hidden />
                            {tc.toolId}
                            {tc.status === "planned" && " (Planned)"}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {msg.retryText && (
                      <div className="mt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void sendMessage(msg.retryText)}
                          disabled={sending}
                        >
                          Retry
                        </Button>
                      </div>
                    )}

                    {msg.toolResults?.map((res, idx) => {
                      if (res.kind === "video_upload_prompt") {
                        return (
                          <ChatVideoUploader
                            key={`${msg.id}-uploader-${idx}`}
                            lang={msg.lang}
                            onResult={handleVideoResult}
                          />
                        );
                      }
                      if (res.kind === "image_upload_prompt") {
                        return (
                          <ChatImageUploader
                            key={`${msg.id}-img-uploader-${idx}`}
                            lang={msg.lang}
                            modelId={res.modelId}
                            license={res.license}
                            onResult={handleImageResult}
                          />
                        );
                      }
                      if (res.kind === "model_status") {
                        return (
                          <div
                            key={`${msg.id}-status-${idx}`}
                            className="mt-3 rounded-xl border border-border bg-background/50 px-3 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>{res.model}</span>
                            <span
                              className={
                                res.status === "online"
                                  ? "text-real"
                                  : res.status === "waking"
                                    ? "text-uncertain"
                                    : "text-fake"
                              }
                            >
                              {res.status.toUpperCase()}
                            </span>
                          </div>
                        );
                      }
                      if (res.kind === "video_quote") {
                        return (
                          <div
                            key={`${msg.id}-quote-${idx}`}
                            className="mt-3 rounded-xl border border-border bg-background/50 px-3 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2"
                          >
                            <span>
                              {res.height}p · {res.seconds}s ({res.detail})
                            </span>
                            <span className="text-highlight">
                              {res.ok ? `${res.credits} cr preview · 0 deducted` : "Limit exceeded"}
                            </span>
                          </div>
                        );
                      }
                      if (res.kind === "planned_feature") {
                        return (
                          <div
                            key={`${msg.id}-planned-${idx}`}
                            className="mt-3 flex flex-wrap items-center gap-2 text-xs"
                          >
                            <Planned />
                            <span className="font-mono text-muted-foreground">{res.toolId}</span>
                          </div>
                        );
                      }
                      if (res.kind === "navigation_links") {
                        return (
                          <div key={`${msg.id}-links-${idx}`} className="mt-3 flex flex-wrap gap-2">
                            {res.links.map((l) => (
                              <Link
                                key={l.to}
                                to={l.to as "/analyze"}
                                className="rounded-xl border border-border bg-background/60 px-3 py-1 text-xs font-medium hover:border-cyan transition"
                              >
                                {msg.lang === "bn" ? l.label_bn : l.label_en} →
                              </Link>
                            ))}
                          </div>
                        );
                      }
                      return null;
                    })}

                    {msg.videoReport && (
                      <>
                        <ChatReportCard
                          result={msg.videoReport.payload}
                          fileName={msg.videoReport.fileName}
                          lang={msg.lang}
                        />
                        {import.meta.env.VITE_EXPERIMENTAL_EXPLAINABLE_FORENSICS === "true" &&
                          (msg.videoReport.timeline || msg.videoReport.explainable) && (
                            <div className="mt-3">
                              <ChatVideoTimelineCard
                                timeline={
                                  msg.videoReport.timeline ?? {
                                    kind: "clip_level_suspicion",
                                    disclaimer:
                                      msg.videoReport.explainable?.disclaimer ??
                                      "Independent clip-level timeline localization unavailable.",
                                    modelName: "aahsann/verifai-deepfake-detector",
                                    durationSec: 8,
                                    clipCount: 0,
                                    suspicionThreshold: 0.6,
                                    overallMaxScore: 0,
                                    clips: [],
                                    suspiciousSegments: [],
                                  }
                                }
                                videoUrl={msg.videoReport.videoUrl}
                                explainable={msg.videoReport.explainable}
                              />
                            </div>
                          )}
                      </>
                    )}
                    {msg.imageReport && (
                      <ChatImageReportCard
                        result={msg.imageReport.payload}
                        fileName={msg.imageReport.fileName}
                        previewUrl={msg.imageReport.previewUrl}
                        lang={msg.lang}
                      />
                    )}
                  </div>

                  {isUser && (
                    <div className="h-8 w-8 shrink-0 rounded-xl bg-secondary border border-border flex items-center justify-center text-foreground mt-0.5">
                      <User className="h-4 w-4" aria-hidden />
                    </div>
                  )}
                </div>
              );
            })}

            {isEmptyConversation && !sending && (
              <div className="rounded-2xl border border-dashed border-border bg-background/30 p-3 text-xs text-muted-foreground">
                Try a starter chip below in English, বাংলা, or Banglish — or click the film icon to
                open the in-chat video uploader.
              </div>
            )}

            {sending && (
              <div
                aria-live="polite"
                className="flex items-center gap-2 text-xs font-mono text-muted-foreground pl-10"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan" />
                <span>Thinking &amp; routing tools…</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="border-t border-border/60 px-3 sm:px-4 py-2 flex items-center gap-1.5 overflow-x-auto bg-bg-surface/30">
            {STARTER_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => void sendMessage(item.prompt)}
                disabled={sending}
                className="shrink-0 rounded-full border border-border bg-background/60 px-3 py-1 text-xs text-muted-foreground hover:text-foreground hover:border-cyan transition"
              >
                {item.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-border p-3 sm:p-4 bg-bg-surface/60 flex items-end gap-2"
          >
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() => void sendMessage("Check if a video is deepfake")}
              disabled={sending}
              title="Open in-chat video deepfake uploader"
              aria-label="Open in-chat video deepfake uploader"
              className="shrink-0"
            >
              <Film className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() => void sendMessage("Check if this photo is AI generated")}
              disabled={sending}
              title="Open in-chat AI image forensics uploader"
              aria-label="Open in-chat AI image forensics uploader"
              className="shrink-0"
            >
              <ImageIcon className="h-4 w-4" />
            </Button>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Ask in English, বাংলা, or Banglish (e.g., ei video ta fake naki check koro)…"
              className="flex-1 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring min-h-[42px] max-h-32"
            />
            <Button type="submit" disabled={sending || !input.trim()} className="shrink-0">
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="sr-only sm:not-sr-only sm:ml-1.5">Send</span>
            </Button>
          </form>
        </section>

        <aside className="hidden lg:block lg:col-span-4 space-y-4">
          <SidebarContent
            ordinaryMessages={ordinaryMessages}
            taskCredits={taskCredits}
            hfStatus={hfStatus}
          />
        </aside>
      </div>
    </div>
  );
}
