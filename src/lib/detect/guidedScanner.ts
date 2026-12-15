import { classifyColorHSV, rgbToHsv } from "./colorUtils";
import { CUBE_DRAFT_FACES_V1, type CubeDraftFaceV1, type CubeDraftTokenV1, type CubeDraftV1 } from "../ui/cubeDraftV1";

export const GUIDED_TOP: Readonly<Record<CubeDraftFaceV1, CubeDraftFaceV1>> = Object.freeze({U:"B",R:"U",F:"U",D:"F",L:"U",B:"U"});
export function guidedCrop(width:number,height:number) {
  const size=Math.min(width,height);
  if(!Number.isFinite(size)||size<1) throw new RangeError("Invalid camera dimensions");
  return {x:(width-size)/2,y:(height-size)/2,size};
}
export function sampleGuidedFace(data:Uint8ClampedArray,size:number):readonly CubeDraftTokenV1[] {
  if(!Number.isInteger(size)||size<30||data.length!==size*size*4) throw new RangeError("Invalid RGBA frame");
  const tokens:CubeDraftTokenV1[]=[];
  const cell=size*0.2, radius=Math.max(1,Math.floor(cell*0.16));
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
    const x=Math.floor(size*0.2+(col+0.5)*cell),y=Math.floor(size*0.2+(row+0.5)*cell);
    const counts={U:0,R:0,F:0,D:0,L:0,B:0,N:0};
    let n=0;
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      const i=((y+dy)*size+x+dx)*4;
      const token=data[i+3]===255?classifyColorHSV(rgbToHsv(data[i],data[i+1],data[i+2])):"N";
      counts[token]++;n++;
    }
    const best=CUBE_DRAFT_FACES_V1.reduce((a,b)=>counts[b]>counts[a]?b:a);
    tokens.push(counts[best]/n>=0.8?best:"N");
  }
  return Object.freeze(tokens);
}
export function combineGuidedFaces(faces:Partial<Record<CubeDraftFaceV1,readonly CubeDraftTokenV1[]>>):CubeDraftV1 {
  const draft:CubeDraftTokenV1[]=[];
  for(const face of CUBE_DRAFT_FACES_V1){
    const observed=faces[face];
    if(!observed||observed.length!==9||observed[4]!==face||observed.some(t=>t!=="N"&&!CUBE_DRAFT_FACES_V1.includes(t))) throw new Error("Missing or mismatched face: "+face);
    draft.push(...observed);
  }
  return Object.freeze(draft);
}
