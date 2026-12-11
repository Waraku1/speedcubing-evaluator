"use client";
import { Text } from "@/components/i18n/Locale";

import Link from "next/link";
import { useEffect, useRef } from "react";

type AppErrorProps = Readonly<{
  error: Error & { digest?: string };
  reset(): void;
}>;

export default function AppError({ reset }: AppErrorProps) {
  const retryRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    retryRef.current?.focus();
  }, []);

  return (
    <main className="app-main" id="workbench-main" tabIndex={-1}>
      <section
        aria-labelledby="app-error-heading"
        className="app-error"
        role="alert"
      >
        <h1 id="app-error-heading"><Text id="ui.evaluatorDown" /></h1>
        <p id="app-error-explanation"><Text id="ui.evaluatorRetryNote" /></p>
        <div className="app-error-actions">
          <button
            aria-describedby="app-error-explanation"
            onClick={reset}
            ref={retryRef}
            type="button"
          ><Text id="ui.retryEvaluator" /></button>
          <Link href="/"><Text id="ui.manualReturn" /></Link>
        </div>
      </section>
    </main>
  );
}
