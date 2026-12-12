export const SCANNER_MODEL_V1 = Object.freeze({
  url: "/models/cube_pose.284726d2638cc8ba.onnx",
  sha256: "284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e",
  bytes: 12_770_043,
});

export const scannerAvailable = process.env.NEXT_PUBLIC_AES_SCANNER_ENABLED === "1";
