import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";
import { Navbar } from "@/components/nav/Navbar";
import { Footer } from "@/components/nav/Footer";
import { LanguageProvider } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { DemoBanner } from "@/components/brand/DemoBanner";
import { ShortcutsHelp } from "@/components/brand/ShortcutsHelp";
import { FloatingChatBot } from "@/components/chat/FloatingChatBot";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-cyan text-glow-cyan">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Signal lost</h2>
        <p className="mt-2 text-sm text-muted-foreground">No data on this URL. Return to base.</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-md border border-cyan/60 px-4 py-2 text-sm text-cyan hover:bg-cyan/10 glow-cyan"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Detection pipeline error</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something failed. Try again or return home.
        </p>
        <div className="mt-6 flex gap-2 justify-center">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-cyan px-4 py-2 text-sm text-[color:var(--bg-deep)] font-semibold glow-cyan"
          >
            Try again
          </button>
          <a href="/" className="rounded-md border border-cyan/40 px-4 py-2 text-sm">
            Home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "VerifAI — Detect Deepfakes in 6 Seconds" },
      {
        name: "description",
        content:
          "Bangladesh's first AI-native deepfake detection. Bangla-first trust infrastructure for journalists, fact-checkers, and citizens.",
      },
      { property: "og:title", content: "VerifAI — Detect Deepfakes in 6 Seconds" },
      {
        property: "og:description",
        content:
          "Bangladesh's first AI-native deepfake detection. Bangla-first trust infrastructure for journalists, fact-checkers, and citizens.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "VerifAI — Detect Deepfakes in 6 Seconds" },
      {
        name: "twitter:description",
        content:
          "Bangladesh's first AI-native deepfake detection. Bangla-first trust infrastructure for journalists, fact-checkers, and citizens.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Syne:wght@500;600;700;800&family=DM+Sans:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background text-foreground">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => {
        void router.invalidate();
        void queryClient.invalidateQueries();
      }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <div className="relative min-h-screen flex flex-col">
          <DemoBanner />
          <Navbar />
          <main className="flex-1">
            <Outlet />
          </main>
          <Footer />
          <ShortcutsHelp />
          <FloatingChatBot />
        </div>
        <Toaster theme="dark" position="bottom-right" richColors />
      </LanguageProvider>
    </QueryClientProvider>
  );
}
