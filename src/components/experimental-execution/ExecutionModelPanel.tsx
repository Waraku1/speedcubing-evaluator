import { Text } from "@/components/i18n/Locale";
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
    <p><strong>{profile.model}</strong>{" "}<Text id="ui.uncalibratedModel" /></p>
    <p><Text id="ui.v1Selection" /></p>
    <label><Text id="ui.handPreference" />{" "}<select value={profile.handPreference} onChange={event =>
      onChange(executionProfileV1(event.target.value === "left" ? "left" : "right", profile.initialGrip))}>
      <option value="right"><Text id="ui.rightHand" /></option><option value="left"><Text id="ui.leftHand" /></option>
    </select></label>
    <label><Text id="ui.startingGrip" />{" "}<select value={profile.initialGrip} onChange={event => {
      const grip = STARTING_GRIPS.find(option => option === event.target.value);
      if (grip) onChange(executionProfileV1(profile.handPreference, grip));
    }}>{STARTING_GRIPS.map(grip => <option key={grip}>{grip}</option>)}</select></label>
  </div>;
}

function rolesLabel(roles: Readonly<Record<string, FingerRole>>) {
  return Object.entries(roles).map(([finger, role]) => `${finger} ${role}`).join(", ");
}

export function ExecutionTracePanel({ result, position }: { result: ExperimentalAnalysisResultV1; position?: number }) {
  return <div className="execution-trace">
    <p><strong>{executionProfileLabel(result.profile)}</strong>{" "}<Text id="ui.assumptionSuffix" /></p>
    <p><Text id="ui.modeledTechniques" />{" "}{result.modeledActions}/{result.actionCount}{" "}<Text id="ui.actionsSentence" />{result.unknownTechniques.length > 0 && <>{" "}<Text id="ui.unknownTechniques" />{" "}<code>{result.unknownTechniques.join(" ")}</code>.</>}
    </p>
    <ul>{EVENT_OBJECTIVES.map(({ key, label }) => <li key={key}>
      {label}: {result.observations[key].value ?? <Text id="ui.unknownLabel" />} ({result.coverage[key]}/{result.actionCount}{" "}<Text id="ui.knownActions" /></li>)}</ul>
    <p><Text id="ui.geometryNotice" /></p>
    <details>
      <summary><Text id="ui.perAction" /></summary>
      <ol className="execution-steps">{result.trace.transitions.map((step, index) => <li key={index} aria-current={position === index + 1 ? "step" : undefined}>
        <strong>{step.move}</strong> · {step.technique?.id ?? <Text id="ui.unknownTechnique" />}
        <dl>
          <dt><Text id="ui.grip" /></dt><dd>{step.before.grip} → {step.after.grip}</dd>
          <dt><Text id="ui.actingHand" /></dt><dd>{step.after.activeHand ?? "—"}</dd>
          <dt><Text id="ui.rolesBefore" /></dt><dd>{rolesLabel(step.before.fingerRoles)}</dd>
          <dt><Text id="ui.rolesAfter" /></dt><dd>{rolesLabel(step.after.fingerRoles)}</dd>
          <dt><Text id="ui.physicalCentersLabel" /></dt><dd>{step.before.physicalOrientation.join("")} → {step.after.physicalOrientation.join("")} (URFDLB)</dd>
          <dt><Text id="ui.assumption" /></dt><dd>{step.after.assumption}</dd>
          <dt><Text id="ui.events" /></dt><dd>{step.events.length ? step.events.map(event => {
            switch (event.kind) {
              case "finger-engagement": return `Engage ${event.finger}`;
              case "grip-change": return `Grip ${event.from} → ${event.to}`;
              case "preparation": return event.description;
              case "rotation": return `Rotation ${event.move}, ${event.quarterTurns} × 90°`;
            }
          }).join(" · ") : <Text id="ui.noEvents" />}</dd>
          {EVENT_OBJECTIVES.some(({ key }) => step.observations[key].status === "UNKNOWN") && <>
            <dt><Text id="ui.unknownObs" /></dt><dd>{EVENT_OBJECTIVES.filter(({ key }) =>
              step.observations[key].status === "UNKNOWN").map(({ label }) => label).join(", ")}</dd>
          </>}
        </dl>
      </li>)}</ol>
    </details>
  </div>;
}
