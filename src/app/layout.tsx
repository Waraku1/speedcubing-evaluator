import { cookies } from "next/headers";
import Link from "next/link";
import { LocaleProvider, Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Algorithm Evaluator for Speedcubing",
  applicationName: "AES",
  description:
    "キューブの解法を探索、比較、分析、保存、練習できます。CFOP、Roux、ZZ に対応。",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const language = (await cookies()).get("aes-language")?.value === "en" ? "en" : "ja";
  return (
    <html lang={language}>
      <body><LocaleProvider initial={language}>{children}
        <footer className="site-footer">
          <Link href="/privacy"><Text id="release.privacy" /></Link>
          <Link href="/licenses"><Text id="release.licenses" /></Link>
        </footer>
      </LocaleProvider></body>
    </html>
  );
}
