import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Sentinel Prime — AI Response Risk Checker",
  description:
    "Model-agnostic proxy layer that scores AI interactions across Performance, Cost, and Responsibility risk dimensions. Built for the Accenture Innovation Challenge 2026.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-[#080808] text-[#f5f5f5] min-h-screen`}
      >
        {/* Navigation Bar */}
        <nav className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-[#080808]">
          <div className="max-w-[900px] mx-auto px-6 h-14 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 group">
              <span className="text-sm font-mono font-bold tracking-tight text-[#f5f5f5] uppercase">
                SP
              </span>
              <span className="text-sm font-medium tracking-tight">
                <span className="text-[#f5f5f5]">
                  Sentinel
                </span>{" "}
                <span className="text-[#888888]">Prime</span>
              </span>
            </Link>
            <div className="flex items-center gap-1">
              <Link
                href="/"
                className="px-3 py-1.5 text-xs font-medium text-[#888888] hover:text-[#f5f5f5] transition-colors duration-150"
              >
                Demo
              </Link>
              <Link
                href="/dashboard"
                className="px-3 py-1.5 text-xs font-medium text-[#888888] hover:text-[#f5f5f5] transition-colors duration-150"
              >
                Dashboard
              </Link>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="pt-14">{children}</main>
      </body>
    </html>
  );
}
