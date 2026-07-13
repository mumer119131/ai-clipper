import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppSidebar } from "@/components/app-sidebar";
import "./globals.css";
import { cn } from "@/lib/utils";

// Inter provides --font-sans (the design system's typeface)
const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Clipper",
  description:
    "Turn long YouTube videos into viral-ready clips with AI-selected highlights, captions, and effects.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn("dark h-full antialiased font-sans", inter.variable, geistMono.variable)}
    >
      <body className="min-h-dvh">
        <div className="flex min-h-dvh">
          <AppSidebar />
          <main className="flex-1 pt-14 md:pl-60 md:pt-0">{children}</main>
        </div>
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
