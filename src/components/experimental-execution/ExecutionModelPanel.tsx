import "./execution.css";
import {
  EVENT_OBJECTIVES, executionProfileV1, STARTING_GRIPS, type ExecutionProfileV1,
  type ExperimentalAnalysisResultV1, type FingerRole,
} from "@/lib/experimental-execution/contracts";

export function executionProfileLabel(profile: ExecutionProfileV1) {
  return `${profile.model} · ${profile.handPreference} preference · ${profile.initialGrip} start`;
}

export function ExecutionProfileControls({ profile, onChange }: {
  profile: ExecutionProfileV1; onChange: (profile: ExecutionProfileV1) => void;
}) {
  return <div className="execution-profile">
    <p><strong>{profile.model}</strong> · Hypothetical and uncalibrated.</p>
    <p>Reuse a compatible grip and available fingers, then prefer the chosen hand, the previous hand, and catalog order.</p>
    <label>Hand preference <select value={profile.handPreference} onChange={event =>
      onChange(executionProfileV1(event.target.value === "left" ? "left" : "right", profile.initialGrip))}>
      <option value="right">Right</option><option value="left">Left</option>
    </select></label>
    <label>Starting grip <select value={profile.initialGrip} onChange={event => {
      const grip = STARTING_GRIPS.find(option => option === event.target.value);
      if (grip) onChange(executionProfileV1(profile.handPreference, grip));
    }}>{STARTING_GRIPS.map(grip => <option key={grip}>{grip}</option>)}</select></label>
  </div>;
}

function rolesLabel(roles: Readonly<Record<string, FingerRole>>) {
  return Object.entries(roles).map(([finger, role]) => `${finger} ${role}`).join(", ");
}

export function ExecutionTracePanel({ result }: { result: ExperimentalAnalysisResultV1 }) {
  return <div className="execution-trace">
    <p><strong>{executionProfileLabel(result.profile)}</strong> · Model assumption</p>
    <p>Techniques modeled for {result.modeledActions}/{result.actionCount} actions.
      {result.unknownTechniques.length > 0 && <> Unknown techniques for <code>{result.unknownTechniques.join(" ")}</code>.</>}
    </p>
    <ul>{EVENT_OBJECTIVES.map(({ key, label }) => <li key={key}>
      {label}: {result.observations[key].value ?? "Unknown"} ({result.coverage[key]}/{result.actionCount} actions known)
    </li>)}</ul>
    <p>Explicit rotation magnitude describes cube geometry. Finger engagements count modeled participation events.</p>
    <details>
      <summary>Per-action execution trace</summary>
      <ol className="execution-steps">{result.trace.transitions.map((step, index) => <li key={index}>
        <strong>{step.move}</strong> · {step.technique?.id ?? "Unknown technique"}
        <dl>
          <dt>Grip</dt><dd>{step.before.grip} → {step.after.grip}</dd>
          <dt>Acting hand</dt><dd>{step.after.activeHand ?? "—"}</dd>
          <dt>Finger roles before</dt><dd>{rolesLabel(step.before.fingerRoles)}</dd>
          <dt>Finger roles after</dt><dd>{rolesLabel(step.after.fingerRoles)}</dd>
          <dt>Physical centers</dt><dd>{step.before.physicalOrientation.join("")} → {step.after.physicalOrientation.join("")} (URFDLB)</dd>
          <dt>Assumption</dt><dd>{step.after.assumption}</dd>
          <dt>Events</dt><dd>{step.events.length ? step.events.map(event => {
            switch (event.kind) {
              case "finger-engagement": return `Engage ${event.finger}`;
              case "grip-change": return `Grip ${event.from} → ${event.to}`;
              case "preparation": return event.description;
              case "rotation": return `Rotation ${event.move}, ${event.quarterTurns} × 90°`;
            }
          }).join(" · ") : "No explicit events"}</dd>
          {EVENT_OBJECTIVES.some(({ key }) => step.observations[key].status === "UNKNOWN") && <>
            <dt>Unknown observations</dt><dd>{EVENT_OBJECTIVES.filter(({ key }) =>
              step.observations[key].status === "UNKNOWN").map(({ label }) => label).join(", ")}</dd>
          </>}
        </dl>
      </li>)}</ol>
    </details>
  </div>;
}
