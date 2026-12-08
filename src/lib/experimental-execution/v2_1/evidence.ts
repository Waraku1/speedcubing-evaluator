import { EVIDENCE_REGISTRY, type ClaimId, type EvidenceKind } from "../v2/evidence";

const rightWristIds = ["r-wrist", "rp-wrist", "r2-cw-wrist", "r2-ccw-wrist", "r2-cw-two-drives", "r2-ccw-two-drives"];
const leftWristIds = ["l-wrist", "lp-wrist", "l2-cw-wrist", "l2-ccw-wrist", "l2-cw-two-drives", "l2-ccw-two-drives"];

export const A_PERM_CONTEXT = "R' B' R U' R D R' U R D' R2 B R";

function claim(sourceId: string, title: string, url: string, section: string, techniqueIds: string[],
  supportedClaim: string, limitations: string, context: string) {
  return { sourceId, title, url, section, techniqueIds, supportedClaim, limitations, context,
    scope: "Public instructional text", evidence: "SOURCE_DESCRIBED" } as const;
}

const ruwix = ["RUWIX-FINGERTRICKS", "Rubik’s Cube Finger Tricks", "https://ruwix.com/the-rubiks-cube/fingertricks/"] as const;
const wiki = ["SPEEDSOLVING-FINGERTRICKS", "Finger tricks", "https://www.speedsolving.com/wiki/index.php/Finger_tricks"] as const;
const cv = ["CV-BASIC", "正しい持ち方、回し方を身につけよう！", "https://cubevoyage.net/how-to-solve/intermediate/correct-solving-style/"] as const;

export const WRIST_EVIDENCE = {
  ruwixRight: claim(...ruwix, "Finger tricks on the standard 3x3 cube · R moves", rightWristIds,
    "Right wrist drives R or R2, using a bottom-edge thumb and fingers toward the top pieces. For R-prime the thumb starts on the front and the fingers on the back. The left hand supports the rest of the cube.",
    "Half-turn direction and segmentation, individual trajectories, and post-turn placements are unspecified.", "Standard two-handed 3×3."),
  ruwixLeft: claim(...ruwix, "Finger tricks on the standard 3x3 cube · L moves", leftWristIds,
    "The author instructs using the corresponding inverted method for L moves.",
    "Individual left contact assignments and direction mapping are implementation-derived assumptions. No anatomical symmetry validation.", "Standard two-handed 3×3."),
  ruwixTop: claim(...ruwix, "Finger tricks on the standard 3x3 cube · U moves", ["u-ruwix-right", "up-ruwix-left"],
    "Right index drives U and left index drives U-prime with a top-layer push.",
    "The specific contact piece, availability, and transition between wrist and finger actions are unspecified.", "Standard two-handed 3×3."),
  ruwixBack: claim(...ruwix, "Finger tricks on the standard 3x3 cube · B moves", [],
    "The article describes reorienting the cube to bring B to the top before performing a top-layer turn.",
    "This describes a rotation and remapped turn, and supplies no direct standalone B drive.", "Reoriented execution only."),
  wikiWrist: claim(...wiki, "Types of turns · Wrist move", [...rightWristIds, ...leftWristIds],
    "Wrist drive turns a layer through the wrist and is conventional for R/L.",
    "The description gives no independent digit count or wrist trajectory.", "General mechanism description."),
  wikiDeeDubb: claim(...wiki, "DeeDubb (DW) Fingertrick Notation · finger, piece, grip and examples", [],
    "The notation separates digits, pieces, and grip. F2-prime uses right thumb and left index at the illustrated positions. Examples give S, S-prime and S2 annotations within particular sequences and grips.",
    "Annotations do not establish a general F2 or S-family entry grip or an independent drive timeline; these examples remain registry-only.",
    "F2′(T3,i1); R2 U S′ U2 S U R2 and S2 D2 S2′ R U R′ U′ D2 with the source’s grip annotations."),
  wikiTloh: claim(...wiki, "Tloh Fingertrick Notation · A-perm example", ["b-prime-tloh-a-perm", "b-tloh-a-perm", "rp-wrist", "r-wrist", "r2-ccw-wrist"],
    "The annotated A-perm identifies right-wrist R turns, a right-ring B-prime push, and a left-index B.",
    "Only the complete annotated sequence is used for the B techniques. Exact contact, grip handoff, and post-action placement are unspecified.",
    A_PERM_CONTEXT),
  cvHold: claim(...cv, "基本の持ち方、回し方; R面、L面の回し方", [...rightWristIds, ...leftWristIds, "u-ruwix-right", "up-ruwix-left"],
    "The basic hold uses named support digits and differentiated hand roles. The described right-hand placement makes R and U available.",
    "Supports capability overlap at an abstract level. Release timing, alternative handedness, and contact trajectories are modeled or unknown.", "Basic illustrative hold."),
  cvFrontBack: claim(...cv, "U面、F面、B面の回し方「トリガー」", ["f-right-index"],
    "Changing the right-hand holding position enables particular F and B-prime triggers.",
    "There is no exact B-prime digit or ready-state definition here, so no unrestricted B technique is added.", "Right-hand trigger after holding-position adjustment."),
} as const;

export const EVIDENCE_21 = { ...EVIDENCE_REGISTRY, ...WRIST_EVIDENCE };
export type Claim21 = ClaimId | keyof typeof WRIST_EVIDENCE;
export type Fact21<T> =
  | Readonly<{ value: T; evidence: Exclude<EvidenceKind, "UNKNOWN">; claims?: readonly Claim21[] }>
  | Readonly<{ value: null; evidence: "UNKNOWN" }>;
export const sourced = <T>(value: T, ...claims: Claim21[]): Fact21<T> => ({ value, evidence: "SOURCE_DESCRIBED", claims });
