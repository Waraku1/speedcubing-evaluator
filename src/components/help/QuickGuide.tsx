"use client";

import { Text } from "@/components/i18n/Locale";

export type QuickTopic = "execution" | "net" | "segments" | "inspection" | "input" | "search" | "comparison" | "scanner" | "playback" | "library";

export function QuickGuide({topic}: {topic: QuickTopic}) {
  return <details className="quick-guide">
    <summary>Quick Guide</summary>
    <p><Text id={`product.guide.${topic}`} /></p>
        {(topic === "comparison" || topic === "execution") && <p><Text id="cost.guide" /></p>}
  </details>;
}
