import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CFOP・Roux・ZZ Solver · AES",
  description: "CFOP・Roux・ZZ の目標を指定し、検証済みの候補手順を比較できます。",
};

export default async function SolverLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#solver-main"><Text id="ui.skipSolver" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/solver" />
    {children}
  </>;
}
