import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Silkscreen, Space_Grotesk } from "next/font/google";
import { AccountProfileProvider } from "@/components/layout/account-profile-provider";
import { DisplayModeProvider } from "@/components/layout/display-mode-provider";
import { FriendsChatDrawer } from "@/components/layout/friends-chat-drawer";
import { SiteFooter } from "@/components/layout/site-footer";
import { SocialDrawerProvider } from "@/components/layout/social-drawer-provider";
import { TopNav } from "@/components/layout/top-nav";
import { isSocialFeaturesEnabled } from "@/lib/features";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const silkscreen = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-silkscreen",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

function resolveMetadataBase(): URL {
  const rawUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();

  if (rawUrl) {
    const normalized = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `https://${rawUrl}`;
    return new URL(normalized);
  }

  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title:
    "SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup",
  description:
    "Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup.",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/img/logo.png?v=2", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    title:
      "SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup",
    description:
      "Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup.",
    siteName: "SBL News",
    type: "website",
    images: [
      {
        url: "/img/logo.png",
        width: 512,
        height: 512,
        alt: "SBL News — Science-Based Lifting News emblem",
      },
    ],
  },
  twitter: {
    card: "summary",
    title:
      "SBL News — Science-Based Lifting Creator Feed, Playbook & Routine Checkup",
    description:
      "Plain-English resistance-training takeaways from curated science-based lifting creators, a 25-variable Training Playbook, and an evidence-grounded Routine Checkup.",
    images: ["/img/logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const socialEnabled = isSocialFeaturesEnabled();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${silkscreen.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("sbl_theme")==="light"?"light":"dark";document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="color-scheme"]');if(m)m.content=t;var d=localStorage.getItem("sbl_display_mode")==="nerd"?"nerd":"gym-floor";document.documentElement.dataset.displayMode=d;}catch(e){document.documentElement.dataset.theme="dark";document.documentElement.dataset.displayMode="gym-floor";}})();`,
          }}
        />
      </head>
      <body className="min-h-screen overflow-x-clip bg-canvas font-sans text-ink antialiased">
        <AccountProfileProvider>
          <DisplayModeProvider>
            <SocialDrawerProvider>
              <TopNav />
              <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
                {children}
              </main>
              <SiteFooter />
              {socialEnabled && <FriendsChatDrawer />}
            </SocialDrawerProvider>
          </DisplayModeProvider>
        </AccountProfileProvider>
      </body>
    </html>
  );
}
