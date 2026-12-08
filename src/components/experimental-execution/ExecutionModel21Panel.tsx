import { useState } from "react";
import { BEAM_WIDTH_V2, DIGITS, STARTS_V2 } from "@/lib/experimental-execution/v2/contracts";
import { CHANNELS_21, profile21, type Analysis21, type Observations21, type Profile21, type State21 } from "@/lib/experimental-execution/v2_1/contracts";
import { EVIDENCE_21, type Fact21 } from "@/lib/experimental-execution/v2_1/evidence";
import "./execution.css";

const evidence = {
  SOURCE_DESCRIBED: "Instructional text", VIDEO_OBSERVED: "Video observation",
  DERIVED_GEOMETRY: "Geometry", MODEL_ASSUMPTION: "Model assumption", UNKNOWN: "Unknown",
};

export function profileLabel21(profile: Profile21) {
  return `${profile.model} · ${profile.handPreference} preference · ${profile.start} start`;
}

function fact(f: Fact21<string | readonly string[]>) {
  if (f.value === null) return "Unknown";
  const value = typeof f.value === "string" ? f.value : f.value.join(", ") || "None";
  return `${value} (${evidence[f.evidence]})`;
}

export function ExecutionProfile21Controls({ profile, onChange }: { profile: Profile21; onChange: (profile: Profile21) => void }) {
  return <div className="execution-profile" lang="en">
    <p><strong>{profile.model}</strong> · {profile.policy}</p>
    <p>Documented techniques with modeled compatibility and up to {BEAM_WIDTH_V2} hypothetical traces.</p>
    <label>Hand preference <select value={profile.handPreference} onChange={event =>
      onChange(profile21(event.target.value === "left" ? "left" : "right", profile.start))}>
      <option value="right">Right</option><option value="left">Left</option>
    </select></label>
    <label>Starting posture <select value={profile.start} onChange={event => {
      const start = STARTS_V2.find(value => value === event.target.value);
      if (start) onChange(profile21(profile.handPreference, start));
    }}>{STARTS_V2.map(start => <option key={start}>{start}</option>)}</select></label>
  </div>;
}

function State({ title, state }: { title: string; state: State21 }) {
  return <section aria-label={title} className="execution-finger-state">
    <h4>{title}</h4>
    <p>Hold: {fact(state.hold)} · physical centers {state.physicalCenters.join("")}</p>
    <p>Capabilities: {state.capabilities.join(", ") || "Unknown"}</p>
    <p>Left hand: {fact(state.hands.left)} · wrist: {fact(state.wrist.left)}. Right hand: {fact(state.hands.right)} · wrist: {fact(state.wrist.right)}.</p>
    <div className="execution-finger-table"><table>
      <thead><tr><th>Finger</th><th>Roles</th><th>Contact</th><th>Availability</th><th>Support</th></tr></thead>
      <tbody>{DIGITS.map(digit => {
        const finger = state.fingers[digit];
        return <tr key={digit}><th scope="row">{digit}</th><td>{fact(finger.roles)}</td><td>{fact(finger.contact)}</td>
          <td>{fact(finger.availability)}</td><td>{fact(finger.support)}</td></tr>;
      })}</tbody>
    </table></div>
  </section>;
}

function Totals({ observations, count }: { observations: Observations21; count?: number }) {
  return <ul>{CHANNELS_21.map(({ key, label }) => {
    const item = observations[key];
    return <li key={key}>{label}: {item.value ?? "Unknown"} · {item.evidence.map(status => evidence[status]).join(", ")}
      {count !== undefined && <> ({item.knownActions}/{count} actions known)</>}
    </li>;
  })}</ul>;
}

export function ExecutionTrace21Panel({ result }: { result: Analysis21 }) {
  const [selected, setSelected] = useState("");
  const trace = result.traces.find(item => item.id === selected) ?? result.traces[0];
  return <section className="execution-trace" aria-label="Evidence-grounded v2.1 execution trace" lang="en">
    <p><strong>{profileLabel21(result.profile)}</strong></p>
    <p>Pareto comparison uses the primary trace. Drive Events count independent drives under this policy. Values are hypothetical event counts.</p>
    <label>Technique trace <select value={trace.id} onChange={event => setSelected(event.target.value)}>
      {result.traces.map((item, index) => <option key={item.id} value={item.id}>
        {index === 0 ? "Primary trace" : `Alternative trace ${index}`}
      </option>)}
    </select></label>
    <p>{trace.steps.filter(step => step.technique).length}/{result.actionCount} actions use catalog techniques.</p>
    <Totals observations={trace.observations} count={result.actionCount} />
    <details><summary>Instructional sources ({trace.claims.length})</summary>
      <ul>{trace.claims.map(key => {
        const claim = EVIDENCE_21[key];
        return <li key={key}><p>{claim.supportedClaim} {claim.limitations}</p>
          {"context" in claim && <p>Scope: {claim.context}</p>}
          <a href={claim.url} target="_blank" rel="noreferrer">{claim.sourceId} · {claim.section}</a></li>;
      })}</ul>
    </details>
    <details><summary>Primitive action timeline</summary>
      <ol key={trace.id}>{trace.steps.map((step, index) => <li key={index}>
        <strong>{step.token}</strong> · {step.technique?.id ?? "Unknown technique"}
        <p><strong>{step.compatibility}</strong> · {step.compatibilityReason}</p>
        {step.technique && <p>{step.technique.assumption}</p>}
        {step.events.map((event, eventIndex) => <details key={eventIndex}>
          <summary>{event.kind}{event.mechanism ? ` · ${event.mechanism.value ?? "Unknown mechanism"}` : ""}
            {event.turnUnits ? ` · ${event.turnUnits} × 90°` : ""}</summary>
          <p>{fact(event.detail)} · Hand: {fact(event.hand)} · Active digits: {fact(event.digits)} · Known support digits: {fact(event.supportDigits)}
            {" · "}Contact: {fact(event.contact)}{event.direction && <> · Direction: {fact(event.direction)}</>}</p>
          {!!event.invalidatedContacts?.length && <p>Contact location became unknown: {event.invalidatedContacts.join(", ")}.</p>}
          <Totals observations={event.observations} />
          <State title="Before primitive" state={event.before} /><State title="After primitive" state={event.after} />
        </details>)}
        {!step.events.length && <details><summary>Unknown hand execution</summary>
          <Totals observations={step.observations} />
          <State title="Before token" state={step.before} /><State title="After token" state={step.after} />
        </details>}
      </li>)}</ol>
    </details>
  </section>;
}
