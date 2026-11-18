import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppSidebar } from "@/components/app-sidebar";
import { getCreatorChannels } from "@/lib/creator-channels";
import "./globals.css";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ["latin"], variable: "--studio-sans", display: "swap" });

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "AI Clipper",
  description:
    "Turn long YouTube videos into viral-ready clips with AI-selected highlights, captions, and effects.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { channels, active } = await getCreatorChannels();
  return (
    <html
      lang="en"
      className={cn("dark h-full antialiased font-sans", inter.variable, geistMono.variable)}
    >
      <body className="min-h-dvh">
        <a
          href="#main-content"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-3 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh">
          <AppSidebar channels={channels.map(({ id, name }) => ({ id, name }))} active={{ id: active.id, name: active.name }} />
          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 flex-1 pt-16 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pt-0 md:pb-0 md:pl-64"
          >
            {children}
          </main>
        </div>
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
