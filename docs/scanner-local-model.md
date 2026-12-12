# Scanner local-model integration

The default build does not distribute the model. Scanner is visible and the owner may select an already-authorized local copy of the pinned ONNX. The browser checks its size and SHA-256 before camera startup; the worker checks again before creating the session from bytes. No model is uploaded, downloaded or persisted by this mode. Retry and retake reuse the in-memory file until the page is left.

The bundled build remains gated by AES_SCANNER_DISTRIBUTION=1. Set AES_SCANNER_LOCAL_MODEL=0 to hide Scanner in a no-model build. This change does not establish clearance for redistribution of the ONNX or other covered code. Keep bundled distribution disabled pending the Corresponding Source/scope/source-offer review.

Acceptance pending: type-check, lint, both builds, default model URL 404, wrong-size and wrong-digest rejection, correct pinned file and real ONNX/WASM initialization, camera cleanup, Solver handoff, no model/frame upload, original bundled Scanner regressions. Physical recognition remains unmeasured.
