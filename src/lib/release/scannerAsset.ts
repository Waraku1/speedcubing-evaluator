export const SCANNER_MODEL_V1 = Object.freeze({
  url: "/models/cube_pose.907c468adb96491b.onnx",
  sha256: "907c468adb96491b9718cb74de78dd4487793c649b0b0cc1a5a8ccb045c4e4e0",
  bytes: 12_770_535,
});

// UI availability is distinct from distribution of model weights.
export const scannerModelBundled = process.env.NEXT_PUBLIC_AES_SCANNER_ENABLED === "1";
export const scannerLocalModelEnabled = process.env.NEXT_PUBLIC_AES_SCANNER_LOCAL_MODEL === "1";
export const scannerAvailable = scannerModelBundled || scannerLocalModelEnabled;

export async function verifyLocalScannerModel(bytes: ArrayBuffer): Promise<boolean> {
  if (bytes.byteLength !== SCANNER_MODEL_V1.bytes || !globalThis.crypto?.subtle) return false;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
  return hex === SCANNER_MODEL_V1.sha256;
}
