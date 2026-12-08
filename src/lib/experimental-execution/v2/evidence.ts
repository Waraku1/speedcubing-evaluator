export type EvidenceKind = "SOURCE_DESCRIBED" | "VIDEO_OBSERVED" | "DERIVED_GEOMETRY" | "MODEL_ASSUMPTION" | "UNKNOWN";

export const INSTRUCTIONAL_SOURCES = {
  "CV-BASIC": {
    title: "正しい持ち方、回し方を身につけよう！",
    url: "https://cubevoyage.net/how-to-solve/intermediate/correct-solving-style/",
  },
  "CV-ADVANCED": {
    title: "より高度な指使いを身につけよう！",
    url: "https://cubevoyage.net/how-to-solve/advanced/advancedfingertricks/",
  },
  "JPERM-FINGERTRICKS": {
    title: "Rubik's Cube Finger Tricks",
    url: "https://www.jperm.net/3x3/fingertricks",
  },
} as const;

type SourceId = keyof typeof INSTRUCTIONAL_SOURCES;

function claim(sourceId: SourceId, section: string, techniqueIds: readonly string[], supportedClaim: string, limitations: string) {
  return { sourceId, ...INSTRUCTIONAL_SOURCES[sourceId], section, techniqueIds, supportedClaim, limitations,
    evidence: "SOURCE_DESCRIBED", scope: "Public instructional text" } as const;
}

export const EVIDENCE_REGISTRY = {
  uPush: claim("CV-ADVANCED", "Uの特殊な回し方 ①–②; U’の特殊な回し方 ①",
    ["u-right-hand-push", "u-left-index-push", "up-right-index-push"],
    "U can be pushed with the whole right hand using index, middle and ring, or with left index. Right index push is U-prime.",
    "Exact timing, pressure and contacts are unspecified."),
  uPull: claim("CV-ADVANCED", "Uの特殊な回し方 ③–⑤",
    ["u-left-index-pull", "up-right-index-pull", "u-right-index-thumb-top", "u-right-ring-pull"],
    "Left index pull is U, and the described right-hand mirror is U-prime. Another right-index U places the right thumb on U. The right ring U pulls from the back side.",
    "The pull descriptions give selected contacts and preparation cues only."),
  upLeft: claim("CV-BASIC", "かっこよく回してみよう - FSC · R U’ R",
    ["up-left-index-trigger"], "The example uses a left-hand trigger for U-prime. The page describes index use for top triggers.",
    "This is an instructional cue in the given context; final grip is unspecified."),
  upThumb: claim("CV-ADVANCED", "U’の特殊な回し方 ②",
    ["up-right-thumb-push"], "A right thumb push is an alternative for U-prime, with a preparation caveat.",
    "The post-action preparation caveat gives no exact event count."),
  uDouble: claim("CV-ADVANCED", "U2の特殊な回し方 ①", ["u2-right-double", "u2-left-double"],
    "Index and middle double triggering is described for either hand.", "Contact map and finger timing are unspecified."),
  uSupport: claim("CV-BASIC", "U面の180度回転「ダブルトリガー」", ["u2-right-double", "u2-left-double"],
    "Index and middle trigger consecutively; the ring finger supports while the middle is lifted.",
    "Exact contact and duration are unspecified."),
  uContinue: claim("CV-ADVANCED", "U2の特殊な回し方 ②", ["u2-index-continuation"],
    "The index trigger continues into another turn as a push without using the middle finger.",
    "The source leaves handedness and timing open; the simulator chooses right hand and groups the continuation as one drive."),
  d: claim("CV-ADVANCED", "Dの特殊な回し方 ①–②; D’の特殊な回し方 ①–②",
    ["d-left-ring", "d-right-thumb", "dp-right-ring", "dp-left-ring-push"],
    "D uses left ring trigger or right thumb push from F. D-prime uses right ring trigger or left ring push.",
    "Only the thumb variant specifies the F contact; no whole-hand grip is supplied."),
  d2: claim("CV-ADVANCED", "D2の特殊な回し方 ①–②",
    ["d2-little-ring", "d2-ring-little"], "Both left little-to-ring and left ring-to-little orders are shown.",
    "No individual contact coordinates or post-turn grip are provided."),
  m: claim("CV-ADVANCED", "Mの特殊な回し方 ①–②; M’の備考",
    ["m-left-ring-push", "m-right-ring-push", "m-left-ring-pull", "m-right-ring-pull", "mp-left-ring", "mp-right-ring"],
    "M has ring push and pull versions on either hand. The introduction describes ring triggering for M-prime.",
    "Exact contact and preparation counts are unspecified."),
  mp: claim("CV-BASIC", "M列の回し方", ["mp-left-ring", "mp-right-ring"],
    "M-prime ring triggering may use the demonstrated right hand or the left hand.", "No detailed contact or final grip is given."),
  m2: claim("CV-ADVANCED", "M2の特殊な回し方 ①–③", ["m2-little-ring", "m2-ring-middle", "m2-bilateral-ring"],
    "M2 alternatives use little and ring, ring and middle, or both ring fingers. Ring/middle requires index support and limits that hand’s U; bilateral ring restricts middle use for U2 double triggering.",
    "Handedness for same-hand variants, bilateral ordering, exact contacts, and duration of restrictions are unspecified."),
  f: claim("CV-ADVANCED", "Fの特殊な回し方 ①–②; F’の特殊な回し方 ①–④",
    ["f-right-index", "f-thumb-drop", "fp-thumb-flick", "fp-left-index", "fp-left-thumb-front", "fp-right-index-push"],
    "F includes a right trigger or a thumb drop from U with middle support on D. F-prime includes a thumb flick, left-index trigger or pull with left thumb on F, and right-index push.",
    "The page specifies only certain contacts. No complete grip or transition timing is given."),
  fBasic: claim("CV-BASIC", "U面、F面、B面の回し方「トリガー」; F面の回し方「はじき上げ」",
    ["f-right-index", "fp-thumb-flick"], "F uses the right-hand trigger with a change of holding position. F-prime can be flicked up with the right thumb and the right hand moves away.",
    "The release description gives no per-digit trajectory or contact duration."),
  ollStart: claim("JPERM-FINGERTRICKS", "OLL Finger Tricks", ["initial-front-thumbs"],
    "The OLL introduction recommends both thumbs on the front at the start and end.",
    "Used only as an optional starting posture. This page text does not identify individual drive techniques; linked videos were not analyzed."),
} as const;

export type ClaimId = keyof typeof EVIDENCE_REGISTRY;
export type Fact<T> = Readonly<{ value: T; evidence: Exclude<EvidenceKind, "UNKNOWN">; claims?: readonly ClaimId[] }> |
  Readonly<{ value: null; evidence: "UNKNOWN" }>;

export const UNKNOWN = { value: null, evidence: "UNKNOWN" } as const;
export const described = <T>(value: T, ...claims: ClaimId[]): Fact<T> => ({ value, evidence: "SOURCE_DESCRIBED", claims });
export const assumed = <T>(value: T): Fact<T> => ({ value, evidence: "MODEL_ASSUMPTION" });
export const geometric = <T>(value: T): Fact<T> => ({ value, evidence: "DERIVED_GEOMETRY" });
