import {
  createEvaluatePostHandlerV1,
  createMethodNotAllowedHandlerV1,
} from "../../../lib/integration/evaluateRouteV1";

import { serverComputationEnabled } from "../../../lib/release/serverComputation";

export const runtime = "nodejs";

export const POST = createEvaluatePostHandlerV1(undefined, undefined, serverComputationEnabled);

const methodNotAllowed = createMethodNotAllowedHandlerV1();

export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
export const HEAD = methodNotAllowed;
