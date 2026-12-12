import Link from "next/link";
import { Text } from "@/components/i18n/Locale";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";
import { scannerAvailable } from "@/lib/release/scannerAsset";
import { helpSections, helpTitleKeys, helpVersion } from "@/lib/i18n/help";

export const dynamic = "force-dynamic";
export const metadata = { title: "製品ガイド | AES" };

export default async function Help() {
  const sections = helpSections.filter(section => scannerAvailable || section.id !== "scanner");
  return <>
    <a href="#guide-main" className="skip-link"><Text id="page.help" /></a>
    <WorkbenchHeader authUser={await getAuthUserV1()} callbackUrl="/help" />
    <main className="app-main help-guide" id="guide-main" data-help-version={helpVersion} tabIndex={-1}>
      <h1 id="guide-title"><Text id="page.help" /></h1>
      <p><Text id="guide.intro" /></p>
      <nav aria-label="AES">
        <Link href="/demo"><Text id="page.demo" /></Link>
      </nav>
      <nav aria-labelledby="guide-title">{sections.map(section =>
        <a key={section.id} href={`#${section.id}`}><Text id={helpTitleKeys[section.id]} /></a>)}</nav>
      {sections.map(section => <section key={section.id} id={section.id}>
        <h2><Text id={helpTitleKeys[section.id]} /></h2>
        {section.items.map(id => <p key={id}><Text id={id} /></p>)}
      </section>)}
    </main>
  </>;
}
