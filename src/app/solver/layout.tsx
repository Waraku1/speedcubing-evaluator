import type { Metadata } from "next";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CFOP Solver | Speedcubing Evaluator",
  description: "Verified CFOP playback and F2L, OLL and PLL candidate search.",
};

export default async function SolverLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#solver-main">Skip to Solver</a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/solver" />
    {children}
  </>;
}
