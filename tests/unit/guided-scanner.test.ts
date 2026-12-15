import {describe,expect,it} from "vitest";
import {combineGuidedFaces,guidedCrop,GUIDED_TOP,sampleGuidedFace} from "../../src/lib/detect/guidedScanner";
import {CUBE_DRAFT_FACES_V1,SOLVED_CUBE_DRAFT_FACELETS_V1,type CubeDraftTokenV1} from "../../src/lib/ui/cubeDraftV1";
const rgb={U:[245,245,245],R:[220,10,10],F:[10,180,10],D:[240,240,10],L:[240,120,10],B:[10,60,220],N:[0,0,0]};
function frame(tokens:CubeDraftTokenV1[]){
 const size=300,data=new Uint8ClampedArray(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const row=Math.floor((y-60)/60),col=Math.floor((x-60)/60),color=row>=0&&row<3&&col>=0&&col<3?rgb[tokens[row*3+col]]:rgb.N;
 data.set([...color,255],(y*size+x)*4);
 }return data;
}
describe("guided scanner",()=>{
 it("samples canonical row-major colors",()=>{const t:CubeDraftTokenV1[]=["U","R","F","D","L","B","N","U","R"];expect(sampleGuidedFace(frame(t),300)).toEqual(t);});
 it("preserves dark patches as unknown",()=>expect(sampleGuidedFace(frame(Array(9).fill("N")),300)).toEqual(Array(9).fill("N")));
 it("rejects invalid frame",()=>expect(()=>sampleGuidedFace(new Uint8ClampedArray(1),300)).toThrow());
 it("matches centered preview crop",()=>expect(guidedCrop(1280,720)).toEqual({x:280,y:0,size:720}));
 it("rejects missing or mismatched center",()=>expect(()=>combineGuidedFaces({U:Array(9).fill("R")})).toThrow());
 it("combines six faces in URFDLB order",()=>{const faces=Object.fromEntries(CUBE_DRAFT_FACES_V1.map(f=>[f,Array(9).fill(f)]));expect(combineGuidedFaces(faces).join("")).toBe(SOLVED_CUBE_DRAFT_FACELETS_V1);expect(GUIDED_TOP).toEqual({U:"B",R:"U",F:"U",D:"F",L:"U",B:"U"});});
});
