import type { Move } from "../../cube/cube";
import { HumanState } from "../state/HumanState";

import type { ExecutionMove } from "./ExecutionMove";

export type Transition<TMove extends ExecutionMove = Move> = {
  before: HumanState;
  move: TMove;
  after: HumanState;
};