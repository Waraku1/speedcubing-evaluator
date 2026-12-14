import { Text } from "@/components/i18n/Locale";
import { useState } from "react";
import {
  BEAM_WIDTH_V2, MODEL_V2, OBSERVATION_CHANNELS_V2, POLICY_V2, STARTS_V2, DIGITS, profileV2,
  type AnalysisV2, type HumanStateV2, type ObservationsV2, type ProfileV2,
} from "@/lib/experimental-execution/v2/contracts";
import { EVIDENCE_REGISTRY, type Fact } from "@/lib/experimental-execution/v2/evidence";
import "./execution.css";

const evidenceLabels = {
  SOURCE_DESCRIBED: "Instructional text", VIDEO_OBSERVED: "Video observation",
  DERIVED_GEOMETRY: "Geometry", MODEL_ASSUMPTION: "Model assumption", UNKNOWN: "Unknown",
} as const;

export function profileLabelV2(profile: ProfileV2) {
  return `${profile.model} · ${profile.handPreference} preference · ${profile.start} start`;
}

export function ExecutionProfileV2Controls({ profile, onChange }: { profile: ProfileV2; onChange: (value: ProfileV2) => void }) {
  return <div className="execution-profile">
    <p><strong>{MODEL_V2}</strong> · {POLICY_V2}</p>
    <p><Text id="ui.v2PathIntro" />{" "}{BEAM_WIDTH_V2}{" "}<Text id="ui.v2PathCount" /></p>
    <label><Text id="ui.handPreference" />{" "}<select value={profile.handPreference} onChange={event =>
      onChange(profileV2(event.target.value === "left" ? "left" : "right", profile.start))}>
      <option value="right"><Text id="ui.rightHand" /></option><option value="left"><Text id="ui.leftHand" /></option>
    </select></label>
    <label><Text id="ui.startingPosture" />{" "}<select value={profile.start} onChange={event => {
      const start = STARTS_V2.find(value => value === event.target.value);
      if (start) onChange(profileV2(profile.handPreference, start));
    }}>{STARTS_V2.map(start => <option key={start}>{start}</option>)}</select></label>
  </div>;
}

function factText(fact: Fact<string | readonly string[]>) {
  if (fact.value === null) return "Unknown";
  const value = typeof fact.value === "string" ? fact.value : fact.value.join(", ") || "None";
  return `${value} (${evidenceLabels[fact.evidence]})`;
}

function State({ title, state }: { title: string; state: HumanStateV2 }) {
  return <section aria-label={title} className="execution-finger-state">
    <h4>{title}</h4>
    <p><Text id="ui.gripField" />{" "}{factText(state.grip)}{" "}<Text id="ui.centerField" />{" "}{state.physicalCenters.join("")}</p>
    <p><Text id="ui.preparationField" />{" "}{factText(state.preparation)}{" "}<Text id="ui.prevTechnique" />{" "}{state.previousTechnique ?? "—"}</p>
    <div className="execution-finger-table"><table>
      <thead><tr><th><Text id="ui.finger" /></th><th><Text id="ui.roles" /></th><th><Text id="ui.contact" /></th><th><Text id="ui.availability" /></th><th><Text id="ui.support" /></th></tr></thead>
      <tbody>{DIGITS.map(digit => {
        const finger = state.fingers[digit];
        return <tr key={digit}><th scope="row">{digit}</th><td>{factText(finger.roles)}</td>
          <td>{factText(finger.contact)}</td><td>{factText(finger.availability)}</td><td>{factText(finger.support)}</td></tr>;
      })}</tbody>
    </table></div>
  </section>;
}

function Observations({ observations, actionCount }: { observations: ObservationsV2; actionCount?: number }) {
  return <ul>{OBSERVATION_CHANNELS_V2.map(({ key, label }) => {
    const result = observations[key];
    return <li key={key}>{label}: {result.value ?? <Text id="ui.unknownLabel" />} · {result.evidence.map(evidence => evidenceLabels[evidence]).join(", ")}
      {actionCount !== undefined && <> ({result.knownActions}/{actionCount}{" "}<Text id="ui.knownActions" /></>}
    </li>;
  })}</ul>;
}

export function ExecutionTraceV2Panel({ result, position }: { result: AnalysisV2; position?: number }) {
  const [selected, setSelected] = useState("");
  const trace = result.traces.find(item => item.id === selected) ?? result.traces[0];
  return <section className="execution-trace" aria-label="Evidence-grounded execution trace">
    <p><strong>{profileLabelV2(result.profile)}</strong></p>
    <p><Text id="ui.v2ParetoScope" /></p>
    <label><Text id="ui.techniqueTrace" />{" "}<select value={trace.id} onChange={event => setSelected(event.target.value)}>
      {result.traces.map((item, index) => <option key={item.id} value={item.id}>
        {index === 0 ? <Text id="ui.primaryTrace" /> : `Alternative trace ${index}`}
      </option>)}
    </select></label>
    <p>{trace.steps.filter(step => step.technique).length}/{result.actionCount}{" "}<Text id="ui.catalogActions" /></p>
    <Observations observations={trace.observations} actionCount={result.actionCount} />
    <details><summary><Text id="ui.sourceSections" />{trace.claims.length})</summary>
      <p><Text id="copy.programSource" /></p>
      <ul lang="en">{trace.claims.map(id => {
        const item = EVIDENCE_REGISTRY[id];
        return <li key={id}><p>{item.supportedClaim} {item.limitations}</p>
          <a href={item.url} target="_blank" rel="noreferrer">{item.sourceId} · {item.section}</a></li>;
      })}</ul>
    </details>
    <details><summary><Text id="ui.primitiveTimeline" /></summary>
      <p><Text id="ui.actionBelongsToMove" /></p>
      <State title="Initial ten-finger state" state={trace.initial} />
      <ol key={trace.id}>{trace.steps.map((step, index) => <li key={index} aria-current={position === index + 1 ? "step" : undefined}>
        <strong>{step.token}</strong> · {step.technique?.id ?? <Text id="ui.unknownTechnique" />}
        {step.technique && <p>{step.technique.assumption}</p>}
        {step.technique?.unspecifiedPreparation && <p><Text id="ui.unknownPreparation" /></p>}
        {step.events.map((event, eventIndex) => <details key={eventIndex}>
          <summary>{event.kind} · {event.digits.value?.join(", ") || <Text id="ui.unknownDigits" />}{event.turnUnits ? ` · ${event.turnUnits} × 90°` : ""}</summary>
          <p>{factText(event.detail)}{" "}<Text id="ui.lowerHandField" />{" "}{factText(event.hand)}{" "}<Text id="ui.lowerDigitsField" />{" "}{factText(event.digits)}{" "}<Text id="ui.lowerContactField" />{" "}{factText(event.contact)}</p>
          <Observations observations={event.observations} />
          <State title="Before primitive" state={event.before} />
          <State title="After primitive" state={event.after} />
        </details>)}
        {!step.events.length && <details>
          <summary><Text id="ui.unsupportedState" /></summary>
          <Observations observations={step.observations} />
          <State title="Before token" state={step.before} /><State title="After token" state={step.after} />
        </details>}
      </li>)}</ol>
    </details>
  </section>;
}
