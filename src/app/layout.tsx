import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Algorithm Evaluator for Speedcubing",
  applicationName: "AES",
  description:
    "ルービックキューブの手順を発見、比較、分析、保存、練習する研究ワークベンチ。CFOP、Roux、ZZ に対応。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
