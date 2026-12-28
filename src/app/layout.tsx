import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { ThemeProvider } from "next-themes";
import { I18nProvider } from "@/lib/i18n";
import { detectHeaderLanguage } from "@/lib/i18n/detect";
import { AuthProvider } from "@/lib/auth/context";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { getPageToken } from "@/lib/auth-server";
import { AppFrame } from "@/components/frame/AppFrame";
import { Toaster } from "sonner";
import { SessionNotice } from "@/components/frame/SessionNotice";
import { schibsted, sora } from "./fonts";
import "./globals.css";

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: "FeedMind: read YouTube",
  description: "Every day, one email sums up your YouTube creators' new videos.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [requestHeaders, initialToken] = await Promise.all([headers(), getPageToken()]);
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  const serverLocale = detectHeaderLanguage(requestHeaders.get('accept-language'));
  // No token can mean a dead session or a failed call: `getPageToken` hides which. The
  // cookie alone is enough to wait for the browser's own check before saying "guest".
  const maybeSignedIn = Boolean(initialToken || getSessionCookie(requestHeaders));
  return (
    <html lang={serverLocale} suppressHydrationWarning>
      <head>
        {/* The empty catch is expected: localStorage throws when storage is
            blocked; the page then simply stays in the light theme. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('feedmind-theme');if(t==='light')return;document.documentElement.classList.add('dark')}catch(e){}})()` }} />
      </head>
      <body
        className={`${schibsted.variable} ${sora.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
          storageKey="feedmind-theme"
          nonce={nonce}
        >
          <ConvexClientProvider initialToken={initialToken}>
          <AuthProvider maybeSignedIn={maybeSignedIn}>
            <I18nProvider serverLocale={serverLocale}>
              <AppFrame>{children}</AppFrame>
              <SessionNotice />
              <Toaster
                toastOptions={{
                  className: '!rounded-lg !border-border !bg-popover !text-foreground !shadow-lg',
                  // Sonner's own grey is made for a white toast.
                  classNames: { description: '!text-muted-foreground' },
                }}
              />
            </I18nProvider>
          </AuthProvider>
          </ConvexClientProvider>
        </ThemeProvider>
        {process.env.NODE_ENV === 'development' && (
          <script src="http://localhost:3030/client.js" async data-designmd-live />
        )}
      </body>
    </html>
  );
}
