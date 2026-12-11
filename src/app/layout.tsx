import { cookies } from "next/headers";
import { LocaleProvider } from "@/components/i18n/Locale";
import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Algorithm Evaluator for Speedcubing",
  applicationName: "AES",
  description:
    "ルービックキューブの手順を発見、比較、分析、保存、練習する研究ワークベンチ。CFOP、Roux、ZZ に対応。",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const language = (await cookies()).get("aes-language")?.value === "en" ? "en" : "ja";
  return (
    <html lang={language}>
      <body><LocaleProvider initial={language}>{children}</LocaleProvider></body>
    </html>
  );
}
