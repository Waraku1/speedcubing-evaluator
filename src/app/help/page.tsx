import Image from "next/image";
import Link from "next/link";
import { Text } from "@/components/i18n/Locale";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";
import { scannerAvailable, scannerModelBundled } from "@/lib/release/scannerAsset";
import type { QuickTopic } from "@/components/help/QuickGuide";

export const dynamic = "force-dynamic";
export const metadata = {title:"Product Guide | AES"};

const topics: readonly {id:QuickTopic; title:string; image?:string; width?:number; height?:number}[] = [
  {id:"net",title:"Net Editor",image:"net",width:624,height:733},
  {id:"input",title:"Face Editor",image:"input",width:478,height:490},
  {id:"scanner",title:"Scanner Capture and Review",image:"scanner",width:1000,height:750},
  {id:"search",title:"Full Solve and Stage Search",image:"search",width:672,height:574},
  {id:"comparison",title:"Candidate Comparison",image:"comparison",width:525,height:815},
  {id:"execution",title:"Execution Variants",image:"execution",width:476,height:749},
  {id:"segments",title:"Segment Practice",image:"segments",width:476,height:405},
  {id:"inspection",title:"2D Inspection",image:"inspection",width:476,height:680},
  {id:"playback",title:"3D Playback",image:"playback",width:476,height:630},
  {id:"library",title:"Library and Backups",image:"library",width:1216,height:750},
];

export default async function Help() {
  const visible = topics.filter(topic => scannerAvailable || topic.id !== "scanner");
  return <>
    <a href="#guide-main" className="skip-link">Product Guide</a>
    <WorkbenchHeader authUser={await getAuthUserV1()} callbackUrl="/help" />
    <main className="app-main help-guide" id="guide-main" tabIndex={-1}>
      <h1>Product Guide</h1>
      <nav aria-labelledby="guide-topics"><span id="guide-topics" className="sr-only"><Text id="execution.guideTopics" /></span>{visible.map(({id,title}) => <a key={id} href={`#${id}`}>{title}</a>)}
        <Link href="/demo">Guided Demo</Link></nav>
      {visible.map(({id,title,image,width,height}) => <section key={id} id={id}>
        <h2>{title}</h2>
        <p><Text id={`product.guide.${id}`} /></p>
        {(id === "comparison" || id === "execution") && <p><Text id="cost.guide" /></p>}
        {id === "scanner" && <>
          {!scannerModelBundled && <p><Text id="release.scannerLocalModel" /></p>}
          <p><Text id="product.guideScannerFixture" /></p>
        </>}
        {image && <Image src={`/guide/${image}.png`} width={width} height={height} alt=""
          unoptimized style={{maxWidth:"100%",height:"auto",border:"1px solid var(--ui-border)"}} />}
      </section>)}
    </main>
  </>;
}
