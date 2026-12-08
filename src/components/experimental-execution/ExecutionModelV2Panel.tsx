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
  return <div className="execution-profile" lang="en">
    <p><strong>{MODEL_V2}</strong> · {POLICY_V2}</p>
    <p>Instructional techniques, modeled state transitions. The beam retains up to {BEAM_WIDTH_V2} traces per sequence.</p>
    <label>Hand preference <select value={profile.handPreference} onChange={event =>
      onChange(profileV2(event.target.value === "left" ? "left" : "right", profile.start))}>
      <option value="right">Right</option><option value="left">Left</option>
    </select></label>
    <label>Starting posture <select value={profile.start} onChange={event => {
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
    <p>Grip: {factText(state.grip)} · physical centers {state.physicalCenters.join("")}</p>
    <p>Preparation: {factText(state.preparation)} · previous technique {state.previousTechnique ?? "—"}</p>
    <div className="execution-finger-table"><table>
      <thead><tr><th>Finger</th><th>Roles</th><th>Contact</th><th>Availability</th><th>Support</th></tr></thead>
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
    return <li key={key}>{label}: {result.value ?? "Unknown"} · {result.evidence.map(evidence => evidenceLabels[evidence]).join(", ")}
      {actionCount !== undefined && <> ({result.knownActions}/{actionCount} actions known)</>}
    </li>;
  })}</ul>;
}

export function ExecutionTraceV2Panel({ result }: { result: AnalysisV2 }) {
  const [selected, setSelected] = useState("");
  const trace = result.traces.find(item => item.id === selected) ?? result.traces[0];
  return <section className="execution-trace" aria-label="Evidence-grounded execution trace" lang="en">
    <p><strong>{profileLabelV2(result.profile)}</strong></p>
    <p>Pareto comparison uses the deterministic primary trace. The alternatives are bounded, hypothetical paths.</p>
    <label>Technique trace <select value={trace.id} onChange={event => setSelected(event.target.value)}>
      {result.traces.map((item, index) => <option key={item.id} value={item.id}>
        {index === 0 ? "Primary trace" : `Alternative trace ${index}`}
      </option>)}
    </select></label>
    <p>{trace.steps.filter(step => step.technique).length}/{result.actionCount} actions use catalog techniques.</p>
    <Observations observations={trace.observations} actionCount={result.actionCount} />
    <details><summary>Instructional sources ({trace.claims.length})</summary>
      <ul>{trace.claims.map(id => {
        const item = EVIDENCE_REGISTRY[id];
        return <li key={id}><p>{item.supportedClaim} {item.limitations}</p>
          <a href={item.url} target="_blank" rel="noreferrer">{item.sourceId} · {item.section}</a></li>;
      })}</ul>
    </details>
    <details><summary>Primitive action timeline</summary>
      <p>Each action belongs to one verified mathematical token. Hand events use before/after experimental state.</p>
      <State title="Initial ten-finger state" state={trace.initial} />
      <ol key={trace.id}>{trace.steps.map((step, index) => <li key={index}>
        <strong>{step.token}</strong> · {step.technique?.id ?? "Unknown technique"}
        {step.technique && <p>{step.technique.assumption}</p>}
        {step.technique?.unspecifiedPreparation && <p>Preparation count is unspecified in the instructional text.</p>}
        {step.events.map((event, eventIndex) => <details key={eventIndex}>
          <summary>{event.kind} · {event.digits.value?.join(", ") || "Unknown digits"}{event.turnUnits ? ` · ${event.turnUnits} × 90°` : ""}</summary>
          <p>{factText(event.detail)} · hand: {factText(event.hand)} · digits: {factText(event.digits)} · contact: {factText(event.contact)}</p>
          <Observations observations={event.observations} />
          <State title="Before primitive" state={event.before} />
          <State title="After primitive" state={event.after} />
        </details>)}
        {!step.events.length && <details>
          <summary>State before and after unsupported token</summary>
          <Observations observations={step.observations} />
          <State title="Before token" state={step.before} /><State title="After token" state={step.after} />
        </details>}
      </li>)}</ol>
    </details>
  </section>;
}
