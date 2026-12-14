import { executionCounts, isRotationMove, type ExecutionMove } from "../cube/executionNotation";
import type { ComparisonPoint } from "../cfop-solver/substep-pareto";
import type { SolvingFrameV1 } from "./contracts";
import { REFERENCE_COST_MODEL_V1, referenceCostAnalysis } from "./referenceCostV1";
import { assumed, UNKNOWN } from "./v2/evidence";
import { techniques21 } from "./v2_1/catalog";
import { profile21, V21_OBJECTIVES, type Capability, type Primitive21, type Technique21 } from "./v2_1/contracts";
import { centerColors, initialState, runTechnique } from "./v2_1/simulate";

export const costs = {model:REFERENCE_COST_MODEL_V1} as const;
export const detailed22 = {model:"evidence-grounded-execution-v2.2"} as const;
export const alternate22 = {...detailed22,policy:"alternate-hand-split"} as const;
export type CoverageProfile = typeof costs | typeof detailed22 | typeof alternate22;
export function isCoverage(value:unknown): value is CoverageProfile {
  if (!value || typeof value !== "object" || !("model" in value)) return false;
  if ("policy" in value) return value.model === detailed22.model && value.policy === alternate22.policy && Object.keys(value).length===2;
  return Object.keys(value).length === 1 &&
    (value.model === costs.model || value.model === detailed22.model);
}
export const COST_AXES = [
  {key:"fingerCost",label:"Finger Cost"}, {key:"gripCost",label:"Grip Cost"},
  {key:"orientationCost",label:"Orientation Cost"}, {key:"continuityCost",label:"Continuity Cost"},
] as const;

type Replay = {moves:readonly ExecutionMove[];playback:readonly string[]};
const access:Record<string,Capability> = {U:"top",D:"bottom",R:"right-wrist",L:"left-wrist",F:"front",B:"back",
  M:"slice",E:"slice",S:"slice",x:"top",y:"top",z:"top"};

// Separate hypothetical paths. No claims or finger/contact assignments are inferred.
function hypothetical(token:ExecutionMove, alternate:boolean):Technique21 {
  const rotation = isRotationMove(token);
  const side:"left"|"right" = token.startsWith("L") ? "left" : token.startsWith("R") ? "right" : alternate ? "left" : "right";
  const hand = assumed<"left"|"right"|"both">(rotation && !alternate ? "both" : side);
  const capability = access[token[0]];
  const phase:"positive-ready"|"negative-ready" = token.endsWith("'") ? "negative-ready" : "positive-ready";
  const wrist = !rotation && !alternate && /^[RLBFD]/.test(token);
  const split = alternate && token.endsWith("2");
  const base = {hand,digits:UNKNOWN,supportDigits:UNKNOWN,contact:UNKNOWN};
  const prepare:Primitive21 = {...base,kind:"REPOSITION",detail:assumed("Establish purchase before the next drive.")};
  const drive:Primitive21 = {...base,kind:"DRIVE",turnUnits:split || !token.endsWith("2") ? 1 : 2,
    detail:assumed(rotation ? alternate ? "Lead the rotation with the left hand." : "Turn the cube with both hands." : "Drive the indicated layer set together."),
    mechanism:assumed(wrist ? "WRIST_DRIVE" as const : "HAND_DRIVE" as const)};
  return {id:"hypothesis-22/"+token+(alternate?"/alternate":"/direct"),token,claims:[],hand,capability,
    supportingHand:rotation ? undefined : assumed(side==="right" ? "left" as const : "right" as const),
    requiredWrist:wrist ? {hand:side,phase:assumed(phase)} : undefined,
    resultingWrist:wrist ? {hand:side,phase:token.endsWith("2") ? UNKNOWN :
      assumed(phase==="positive-ready" ? "negative-ready" as const : "positive-ready" as const)} : undefined,
    primitives:[prepare,drive,...(split ? [prepare,drive] : [])],
    assumption:"Explicit purchase and supported drive. Unspecified contacts remain unknown."};
}

export function analyze22(replay:Replay,frame:SolvingFrameV1,alternate=false) {
  if (replay.playback.length !== replay.moves.length+1) throw new Error("Missing physical replay.");
  let state = initialState(replay,frame,profile21());
  const notation = replay.moves.join(" ");
  return replay.moves.map((token,index)=>{
    const colors = centerColors(replay.playback[index+1],frame);
    const catalog = techniques21(token,notation,index,state.previousTechnique);
    // Rotation requires neutral entry even where a side hold permits U turns.
    const entry = isRotationMove(token) && state.hold.value !== "neutral" ? {...state,capabilities:[]} : state;
    const options = [...catalog,hypothetical(token,false),hypothetical(token,true)]
      .flatMap(technique=>runTechnique(entry,token,colors,technique,true) ?? []);
    // Prefer a complete catalog path. Never fill gaps in one path with observations from another.
    const step = alternate ? options[options.length-1] : options.find(option=>V21_OBJECTIVES.every(axis=>option.observations[axis.key].value!==null)) ?? options[0];
    const before=state;
    state = step.after;
    const magnitude = isRotationMove(token) ? token.endsWith("2") ? 2 : 1 : 0;
    return {...step,before,alternatives:options.filter(item=>item!==step).map(item=>item.technique?.id),
      observations:{...step.observations,rotationMagnitude:{value:magnitude,knownActions:1,evidence:["DERIVED_GEOMETRY"] as const}},
      events:step.events.map((event,i)=>i===0 ? {...event,before} : event.kind==="DRIVE" && magnitude ? {...event,observations:{...event.observations,
        rotationMagnitude:{...event.observations.rotationMagnitude,value:event.turnUnits ?? null}}}:event)};
  });
}

export function coverageAnalysis(replay:Replay,frame:SolvingFrameV1,profile:CoverageProfile) {
  const trace = profile.model === detailed22.model ? analyze22(replay,frame,"policy" in profile) : null;
  const axes = trace ? V21_OBJECTIVES : COST_AXES;
  const steps = trace ? trace.map(step=>V21_OBJECTIVES.map(axis=>step.observations[axis.key].value))
    : referenceCostAnalysis(replay.moves).steps.map(step=>COST_AXES.map(axis=>step[axis.key]));
  const values = axes.map((_,i)=>steps.reduce<number|null>((sum,row)=>{
    const value=row[i];
    return sum===null || value===null ? null : sum+value;
  },0));
  const [a,b,c,d]=values;
  const identity=JSON.stringify([profile.model,"policy" in profile ? profile.policy : "default",frame.down,frame.front,centerColors(replay.playback[0],frame)]);
  const point:ComparisonPoint|null = a===null||b===null||c===null||d===null ? null :
    {identity,objectives:[executionCounts(replay.moves).turnCount,a,b,c,d]};
  return {axes,steps,point,trace,values,moves:replay.moves,profile};
}
