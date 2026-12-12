import { createHash } from "node:crypto";
import { SCANNER_MODEL_V1 } from "./scannerAsset";

export function verifyScannerModel(bytes: Uint8Array): void {
  if (bytes.length !== SCANNER_MODEL_V1.bytes ||
      createHash("sha256").update(bytes).digest("hex") !== SCANNER_MODEL_V1.sha256) {
    throw new Error("The staged Scanner model does not match the pinned size and SHA-256.");
  }
}
