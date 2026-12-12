import Link from "next/link";
import { Text } from "@/components/i18n/Locale";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";
import { exampleId, SOLVER_EXAMPLES } from "@/lib/ui/solverExamples";

export const dynamic = "force-dynamic";
export const metadata = { title: "ガイド付きデモ | AES" };

export default async function Demo() {
  return <>
    <a className="skip-link" href="#demo-main"><Text id="release.guidedDemo" /></a>
    <WorkbenchHeader authUser={await getAuthUserV1()} callbackUrl="/demo" />
    <main className="app-main help-guide" id="demo-main" tabIndex={-1}>
      <h1><Text id="release.guidedDemo" /></h1>
      <p><Text id="release.demoIntro" /></p>
      <ul className="demo-examples">
        {SOLVER_EXAMPLES.map(example => (
          <li key={example.id}>
            <h2><Link href={`/solver?example=${exampleId(example)}`}>{example.label}</Link></h2>
            <p><Text id={`copy.example.${example.id}`} /></p>
          </li>
        ))}
      </ul>
      <p><Text id="ui.demoBounds" /></p>
      <Link href="/help"><Text id="page.help" /></Link>
    </main>
  </>;
}
