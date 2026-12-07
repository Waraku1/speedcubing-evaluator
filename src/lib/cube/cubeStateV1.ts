import {
  CUBE_FACELET_FORMAT_V1,
  type CubeFaceletStateV1,
} from "../../types/solver-v1";
import { sha256V1 } from "../solver/solverIdentityV1";
import { SolverV1Error } from "../solver/solverErrorsV1";

import { assertPhysicallySolvableCubeFaceletsV1, assertRepresentation } from "./cubeFaceletValidationV1";

export { assertPhysicallySolvableCubeFaceletsV1 } from "./cubeFaceletValidationV1";

function stateIdFor(facelets: string): string {
  return sha256V1(CUBE_FACELET_FORMAT_V1 + facelets);
}

export function createCubeFaceletStateV1(facelets: unknown): CubeFaceletStateV1 {
  assertRepresentation(facelets);
  assertPhysicallySolvableCubeFaceletsV1(facelets);

  return Object.freeze({
    schemaId: "CubeFaceletStateV1",
    format: CUBE_FACELET_FORMAT_V1,
    facelets,
    stateId: stateIdFor(facelets),
  });
}

export function parseCubeFaceletStateV1(input: unknown): CubeFaceletStateV1 {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new SolverV1Error("INVALID_CUBE_STATE");
  }

  const record = input as Record<string, unknown>;
  const expectedKeys = ["facelets", "format", "schemaId", "stateId"];

  if (
    Object.keys(record).sort().join("|") !== expectedKeys.join("|") ||
    record.schemaId !== "CubeFaceletStateV1" ||
    record.format !== CUBE_FACELET_FORMAT_V1
  ) {
    throw new SolverV1Error("INVALID_CUBE_STATE");
  }

  assertRepresentation(record.facelets);

  if (record.stateId !== stateIdFor(record.facelets)) {
    throw new SolverV1Error("INVALID_CUBE_STATE");
  }

  assertPhysicallySolvableCubeFaceletsV1(record.facelets);

  return Object.freeze({
    schemaId: "CubeFaceletStateV1",
    format: CUBE_FACELET_FORMAT_V1,
    facelets: record.facelets,
    stateId: record.stateId,
  });
}
