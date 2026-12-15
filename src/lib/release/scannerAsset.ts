export const SCANNER_MODEL_V1 = Object.freeze({
  url: "/models/aes-scanner-v1.284726d2638cc8ba.onnx",
  sha256: "284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e",
  bytes: 12_770_043,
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
