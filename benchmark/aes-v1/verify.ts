import Cube from "cubejs";
import { executionCounts, parseExecutionAlgorithm, toCubeJsMove } from "../../src/lib/cube/executionNotation";
import type { SubstepCandidate } from "../../src/lib/cfop-solver/substep-types";
import { context, type Case } from "./dataset";

const slots = [[8,4],[9,5],[11,7],[10,6]] as const;
const slotNames = ["FR","FL","BR","BL"];
const uAligned = ["","U","U'","U2"].map(move=>new Cube().move(move).toJSON().cp.join(","));
export function goalPredicate(c:Case, initial:Cube) {
  const initialPieces = initial.toJSON();
  const pair = (x: ReturnType<Cube["toJSON"]>, [e,k]:readonly [number,number]) => x.ep[e]===e && !x.eo[e] && x.cp[k]===k && !x.co[k];
  const required = slots.filter((pieces,i)=>c.slot===slotNames[i]||pair(initialPieces,pieces));
  return (cube:Cube) => {
    const x = cube.toJSON();
    const cross = [4,5,6,7].every(i=>x.ep[i]===i&&!x.eo[i]);
    const eo = x.eo.every(v=>v===0);
    const upper = x.cp.slice(0,4).every((_,i)=>!x.co[i]);
    const left = x.center[4]===4 && pair(x,[9,5]) && pair(x,[10,6]) && x.ep[6]===6 && !x.eo[6];
    const right = x.center[1]===1 && pair(x,[8,4]) && pair(x,[11,7]) && x.ep[4]===4 && !x.eo[4];
    switch(c.goal.id) {
      case "f2l":return cross && required.every(p=>pair(x,p));
      case "oll":return slots.every(p=>pair(x,p)) && cube.asString().slice(0,9)==="UUUUUUUUU";
      case "pll": case "lse": case "zz-pll": return cube.asString()===new Cube().asString();
      case "first-block":return left;
      case "second-block":return left && right;
      case "cmll":return left && right && upper && x.cp.slice(0,4).every((p,i)=>p===i);
      case "eo":return eo;
      case "eocross":return eo && cross;
      case "zz-f2l":return eo && cross && required.every(p=>pair(x,p));
      case "ocll":return eo && cross && slots.every(p=>pair(x,p)) && upper;
    }
  };
}
export function intermediate(c:Case,cube:Cube) {
  if(c.goal.id!=="lse"&&c.goal.id!=="second-block") return true;
  const x=cube.toJSON();
  const side=(edges:number[], corners:number[],center:number)=>x.center[center]===center &&
    edges.every(i=>x.ep[i]===i&&!x.eo[i]) && corners.every(i=>x.cp[i]===i&&!x.co[i]);
  return side([6,9,10],[5,6],4) && (c.goal.id!=="lse" || side([4,8,11],[4,7],1) &&
    x.co.every(value=>value===0) && uAligned.includes(x.cp.join(",")));
}
export function verify(c:Case,start:string,candidate:SubstepCandidate) {
  try {
    const moves=parseExecutionAlgorithm(candidate.algorithm);
    if(moves.join(" ")!==candidate.algorithm || moves.join(" ")!==candidate.moves.join(" ") ||
      moves.some(move=>!c.alphabet.includes(move))) throw new Error("Notation or alphabet mismatch");
    const counts=executionCounts(moves);
    if(Object.entries(counts).some(([key,count])=>candidate[key as keyof typeof counts]!==count) ||
      counts.turnCount!==moves.length || !moves.length) throw new Error("Move metric mismatch");
    const cube=Cube.fromString(start);
    const goal=goalPredicate(c,cube);
    if(candidate.playback.length!==moves.length+1 || candidate.playback[0]!==start) throw new Error("Playback start or length mismatch");
    moves.forEach((move,i)=>{
      cube.move(toCubeJsMove(move));
      if(cube.asString()!==candidate.playback[i+1]||!intermediate(c,cube)) throw new Error("Physical replay or intermediate invariant mismatch");
    });
    if(c.goal.method==="cfop") cube.move(cube.upright());
    if(!goal(cube)) throw new Error("Terminal goal mismatch");
    return null;
  } catch(error) {return String(error);}
}

export function oracle(c:Case,maxDepth=4,maxNodes=100000) {
  const {state}=context(c);
  const goal=goalPredicate(c,Cube.fromString(state));
  const queue=[{state,distance:0}];
  const seen=new Set([state]);
  for(let i=0;i<queue.length;i++){
    const current=queue[i], cube=Cube.fromString(current.state);
    if(goal(cube)) return {distance:current.distance,nodes:seen.size,reason:null};
    if(current.distance===maxDepth) continue;
    for(const move of parseExecutionAlgorithm(c.alphabet.join(" "))){
      const successor=new Cube(cube.toJSON()).move(toCubeJsMove(move));
      if(!intermediate(c,successor)) continue;
      if(c.goal.method==="cfop") successor.move(successor.upright());
      const state=successor.asString();
      if(seen.has(state)) continue;
      if(seen.size>=maxNodes) return {distance:null,nodes:seen.size,reason:"node limit"};
      seen.add(state);queue.push({state,distance:current.distance+1});
    }
  }
  return {distance:null,nodes:seen.size,reason:"depth limit"};
}
