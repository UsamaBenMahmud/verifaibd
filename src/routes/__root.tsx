import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";
import { Navbar } from "@/components/nav/Navbar";
import { Footer } from "@/components/nav/Footer";
import { LanguageProvider } from "@/lib/i18n";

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

function ErrorComponent({ error, reset }: ErrorComponentProps) {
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
      { title: "VerifAI | Privacy-preserving deepfake defense" },
      {
        name: "description",
        content:
          "Privacy-preserving deepfake defense for sovereign digital identity. Media is deleted after analysis; only a signed receipt is kept.",
      },
      { property: "og:title", content: "VerifAI | Privacy-preserving deepfake defense" },
      {
        property: "og:description",
        content:
          "Privacy-preserving deepfake defense for sovereign digital identity. Media is deleted after analysis; only a signed receipt is kept.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "VerifAI | Privacy-preserving deepfake defense" },
      {
        name: "twitter:description",
        content:
          "Privacy-preserving deepfake defense for sovereign digital identity. Media is deleted after analysis; only a signed receipt is kept.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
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
    <html lang="en" className="dark scroll-smooth">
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
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-cyan focus:px-3 focus:py-2 focus:text-[color:var(--bg-deep)]">Skip to content</a>
        <div className="relative min-h-screen flex flex-col">
          <Navbar />
          <main id="main" className="flex-1">
            <Outlet />
          </main>
          <Footer />
        </div>
        <Toaster theme="system" position="bottom-right" richColors />
      </LanguageProvider>
    </QueryClientProvider>
  );
}
