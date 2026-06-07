// Floating Gemini-powered chat bot, mounted globally on every route.
import { useEffect, useRef, useState } from "react";
import { Bot, Send, X, Sparkles, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { chatAssistant } from "@/lib/aiAssist.functions";

type Msg = { role: "user" | "ai"; text: string };

const STARTER: Msg = {
  role: "ai",
  text: "আমি আপনাকে সাহায্য করতে এখানে আছি। How can I help you today? Ask me about deepfakes, laws, or what to do if you're a victim.",
};

export function FloatingChatBot() {
  const ask = useServerFn(chatAssistant);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([STARTER]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs, open, busy]);

  // Allow other components to programmatically open the chat panel.
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("verifai:open-chat", handler);
    return () => window.removeEventListener("verifai:open-chat", handler);
  }, []);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const history = next
        .filter((m) => m !== STARTER)
        .map((m) => ({ role: m.role, text: m.text }));
      const r = await ask({ data: { history } });
      setMsgs((m) => [...m, { role: "ai", text: r.reply }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "ai", text: "Sorry — I couldn't respond just now. Please try again in a moment." }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open AI assistant"
          className="fixed bottom-5 right-5 z-[60] h-14 w-14 rounded-full bg-cyan text-[color:var(--bg-deep)] shadow-lg glow-cyan-strong hover:scale-110 transition flex items-center justify-center"
        >
          <span className="text-2xl" aria-hidden>🤖</span>
        </button>
      )}

      {/* Panel */}
      {open && (
        <div
          className="fixed z-[60] bottom-5 right-5 left-5 sm:left-auto sm:w-[350px] h-[500px] max-h-[80vh] rounded-2xl border border-cyan/40 shadow-2xl flex flex-col overflow-hidden animate-slide-in-right"
          style={{ background: "#0A192F" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-cyan/20" style={{ background: "rgba(0, 212, 255, 0.05)" }}>
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="h-5 w-5 text-cyan shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-display font-bold text-white truncate">🤖 VerifAI Assistant</div>
                <div className="text-[10px] font-mono text-cyan flex items-center gap-1">
                  <Sparkles className="h-2.5 w-2.5" /> Powered by Gemini
                </div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="text-white/70 hover:text-white p-1">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scroller} className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-white text-[#0A192F] rounded-br-sm"
                      : "bg-[#11283f] text-white border border-cyan/20 rounded-bl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-3 py-2 bg-[#11283f] border border-cyan/20 text-cyan inline-flex items-center gap-2 text-xs">
                  <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div className="border-t border-cyan/20 p-2 flex gap-2" style={{ background: "rgba(0, 212, 255, 0.04)" }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 500))}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
              placeholder="Ask anything…"
              className="flex-1 rounded-md bg-[#0A192F] border border-cyan/30 px-3 py-2 text-sm text-white focus:border-cyan focus:outline-none focus:ring-2 focus:ring-cyan/30"
            />
            <button
              onClick={send}
              disabled={busy || !input.trim()}
              className="rounded-md bg-cyan text-[#0A192F] px-3 font-bold disabled:opacity-50 hover:glow-cyan transition"
              aria-label="Send"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
