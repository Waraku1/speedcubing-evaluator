import { GuidedScanner } from "@/components/scanner/GuidedScanner";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";
import { validScannerReturnId } from "@/lib/ui/scannerReturn";
export const dynamic = "force-dynamic";
export const metadata = { title: "Guided Scanner · AES" };
export default async function GuidedScannerPage({searchParams}:{searchParams:Promise<{scan?:string}>}) {
  const scan=(await searchParams).scan;
  const user=await getAuthUserV1();
  return <><WorkbenchHeader authUser={user} callbackUrl="/detect/guided"/><main className="app-main"><h1>Guided Scanner</h1><GuidedScanner returnId={validScannerReturnId(scan)?scan:undefined}/></main></>;
}
