"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {useLocale} from "@/components/i18n/Locale";
import {CUBE_DRAFT_FACES_V1,type CubeDraftFaceV1,type CubeDraftTokenV1,type CubeDraftV1} from "@/lib/ui/cubeDraftV1";
import {combineGuidedFaces,guidedCrop,GUIDED_TOP,sampleGuidedFace} from "@/lib/detect/guidedScanner";
import {createScannerDraftHandoffV1,serializeScannerDraftHandoffV1,SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1} from "@/lib/ui/scannerDraftHandoffV1";
import {scannerReturnPath,scannerReturnStorageKey} from "@/lib/ui/scannerReturn";
import {ScanReview} from "./ScanReview";
import styles from "./scanner.module.css";

const names={U:["White","白"],R:["Red","赤"],F:["Green","緑"],D:["Yellow","黄"],L:["Orange","橙"],B:["Blue","青"]} as const;
const colors={U:"#fff",R:"#d82025",F:"#169b54",D:"#f2d429",L:"#ed8120",B:"#235fc8",N:"#777"};
type Faces=Partial<Record<CubeDraftFaceV1,readonly CubeDraftTokenV1[]>>;
export function GuidedScanner({returnId}:{returnId?:string}){
  const {language}=useLocale(),ja=language==="ja";
  const tr=(en:string,jp:string)=>ja?jp:en;
  const router=useRouter();
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),epoch=useRef(0),busyRef=useRef(false);
  const [active,setActive]=useState(false),[starting,setStarting]=useState(false),[faceIndex,setFaceIndex]=useState(0);
  const [faces,setFaces]=useState<Faces>({}),[sample,setSample]=useState<readonly CubeDraftTokenV1[]|null>(null);
  const [review,setReview]=useState<CubeDraftV1|null>(null),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false);
  const face=CUBE_DRAFT_FACES_V1[faceIndex],faceName=(f:CubeDraftFaceV1)=>names[f][ja?1:0]+" · "+f;
  const stop=useCallback(()=>{
    epoch.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;
    if(video.current)video.current.srcObject=null;
  },[]);
  useEffect(()=>{
    const leave=()=>{stop();setActive(false);setStarting(false);setSample(null);};
    const visibility=()=>{if(document.visibilityState==="hidden")leave();};
    window.addEventListener("aes:scanner-exit",leave);document.addEventListener("visibilitychange",visibility);
    return()=>{stop();window.removeEventListener("aes:scanner-exit",leave);document.removeEventListener("visibilitychange",visibility);};
  },[stop]);
  async function start(){
    stop();const id=epoch.current;setStarting(true);setActive(false);setError(null);setSample(null);
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera unavailable");
      const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:720},height:{ideal:720}},audio:false});
      if(epoch.current!==id){next.getTracks().forEach(t=>t.stop());return;}
      stream.current=next;
      if(!video.current)throw Error("No video");
      video.current.srcObject=next;await video.current.play();
      if(epoch.current===id){setActive(true);setStarting(false);}
    }catch{
      if(epoch.current===id){stop();setStarting(false);setActive(false);setError(tr("Camera unavailable. Check permission and retry.","カメラを利用できません。権限を確認して再試行してください。"));}
    }
  }
  function capture(){
    setError(null);setSample(null);
    try{
      const v=video.current;if(!active||!v||v.readyState<2)throw Error("Not ready");
      const crop=guidedCrop(v.videoWidth,v.videoHeight),canvas=document.createElement("canvas");canvas.width=canvas.height=300;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("No canvas");
      ctx.drawImage(v,crop.x,crop.y,crop.size,crop.size,0,0,300,300);
      const next=sampleGuidedFace(ctx.getImageData(0,0,300,300).data,300);setSample(next);
      if(next[4]!==face)setError(tr("Center color does not match. Re-align and recapture.","中心色が一致しません。指定面を合わせ直して撮影してください。"));
    }catch{setError(tr("Frame unavailable. Retry.","画像を取得できません。再試行してください。"));}
  }
  function accept(){
    if(!sample||sample[4]!==face)return;
    const next={...faces,[face]:sample};setFaces(next);setSample(null);setError(null);
    if(faceIndex===5){try{const draft=combineGuidedFaces(next);stop();setActive(false);setReview(draft);}catch{setError(tr("Incomplete scan. Restart.","読み取りが不完全です。やり直してください。"));}}
    else setFaceIndex(i=>i+1);
  }
  function reset(){stop();setActive(false);setStarting(false);setFaceIndex(0);setFaces({});setSample(null);setReview(null);setError(null);}
  function handoff(draft:CubeDraftV1){
    if(busyRef.current)return;busyRef.current=true;setBusy(true);
    try{
      sessionStorage.setItem(returnId?scannerReturnStorageKey(returnId):SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,serializeScannerDraftHandoffV1(createScannerDraftHandoffV1(draft)));
      stop();router.push(scannerReturnPath(returnId));
    }catch{busyRef.current=false;setBusy(false);setError(tr("Unable to save draft.","確認済み状態を保存できませんでした。"));}
  }
  return <div className={styles.scanner} data-guided-scanner>
    <nav className={styles.navigation}><Link href={scannerReturnPath(returnId)}>{tr("Manual entry","手動入力")}</Link><Link href={returnId?"/detect?scan="+returnId:"/detect"}>{tr("Scanner options","Scannerの選択")}</Link></nav>
    <section className={styles.launcher}>
      <h2>{tr("Guided camera scan · no model required","ガイド付きカメラ認識・モデル不要")}</h2>
      <p>{tr("Scan six faces without turning layers. Align each face square-on. Colors are sampled locally, not AI geometry detection. Review every sticker before Solver.","層を回さず、キューブ全体を持ち替えて6面を読み取ります。各面を正面からガイドに合わせます。色は端末内で判定し、AIによる形状検出は行いません。Solverへ移る前に全ステッカーを確認してください。")}</p>
    </section>
    {review?<ScanReview initialDraft={review} mismatch={false} busy={busy} storageError={error} onUseDraft={handoff} onCancel={reset} onRetake={()=>reset()} onRetakeAll={reset}/>:<>
      <section className={styles.cameraPanel}>
        <h2>{faceIndex+1}/6 · {faceName(face)}</h2>
        <p>{tr("Top edge must touch","上辺に隣接させる面")}: <strong>{faceName(GUIDED_TOP[face])}</strong></p>
        <p>{tr("Align the outer sticker square to the grid. Do not mirror the camera.","外側のステッカーの四角形をグリッドに合わせます。カメラは反転させないでください。")}</p>
        <div className={styles.guidedViewport} data-active={active}>
          <video ref={video} muted playsInline autoPlay aria-label={tr("Unmirrored camera","非反転カメラ")}/>
          <div className={styles.guidedGrid} aria-hidden="true">{Array.from({length:9},(_,i)=><span key={i}/>)}</div>
        </div>
        <div className={styles.actions}>
          {!active?<button className={styles.primaryButton} disabled={starting} onClick={()=>void start()}>{starting?tr("Starting camera…","カメラ起動中…"):tr("Start camera","カメラ開始")}</button>:<button className={styles.primaryButton} onClick={capture}>{tr("Capture face","面を撮影")}</button>}
          <button className={styles.secondaryButton} onClick={reset}>{tr("Cancel / restart","中止・最初から")}</button>
        </div>
      </section>
      {sample&&<section className={styles.reviewPanel}>
        <h2>{tr("Check sampled colors","判定色の確認")}</h2>
        <div className={styles.guidedSwatches}>{sample.map((token,i)=><span key={i} style={{background:colors[token],color:token==="U"?"#000":"#fff"}}>{token==="N"?"?":token}</span>)}</div>
        <p>{tr("Unknown stickers can be corrected in final review. Recapture if misaligned.","不明色は最後の確認画面で修正できます。位置がずれていれば再撮影してください。")}</p>
        <button className={styles.primaryButton} disabled={sample[4]!==face} onClick={accept}>{faceIndex===5?tr("Review six faces","6面を確認"):tr("Accept and next face","確定して次の面")}</button>
      </section>}
      {error&&<p role="alert" className={styles.storageError}>{error}</p>}
    </>}
  </div>;
}
