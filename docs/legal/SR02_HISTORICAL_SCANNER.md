# SR-02 — Historical Scanner release closure (2026-12-14)

Status: **CANDIDATE / PUBLIC MODEL DISTRIBUTION HOLD.** The owner selects AGPL-3.0 for the combined AES release and retains the historical Scanner model and its decoder. No retraining or substitution is requested.

## Verified identity and owner statement

- Model: `cube_pose.284726d2638cc8ba.onnx`; 12,770,043 bytes; Git blob `63f77e5df8ae30f9631b04bfcd33386d804548c2`; manifest SHA-256 `284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e`.
- Historical Git revision: `844233fa1b890c0dc5b80eb2079a9e816b06c565`. Actual GitHub artifact bytes were read and ONNX metadata inspected on 2026-12-14.
- ONNX metadata: export 2026-06-02T11:45:48.031563; Ultralytics 8.4.60; dataset path /content/rubiks-pose-3/data.yaml; cube; 7x3 keypoints; AGPL-3.0 License.
- Owner confirms submitted Colab notebook and data materials relate to the historical training. Dataset export documents identify Roboflow rubiks-pose v3, CC BY 4.0, workspace nikki-dp5p8; https://universe.roboflow.com/nikki-dp5p8/rubiks-pose-2pat0/dataset/3.
- Important qualification: submitted December best.pt metadata contains 2026-12-14T06:28:02.527234+00:00, and best.onnx metadata contains 2026-12-14T06:48:17.357101+00:00 and Ultralytics 8.4.237. Its SHA-256 is `907c468adb96491b9718cb74de78dd4487793c649b0b0cc1a5a8ccb045c4e4e0`. The two ONNX files contain different learned tensor bytes, including model.0.conv.weight. They are not interchangeable. The notebook and dataset corroborate provenance, but the December checkpoint cannot be represented as the original June checkpoint.
- Existing team-only Preview at `2886f93b8b02d0f75c8a5b9d32bd26dca023cdb9` uses the historical model. Do not merge its disposable deployment branch.

## Licensing policy and publication inventory

The proposed combined AES release is AGPL-3.0-only, preserving original MIT permissions and notices in LICENSES/MIT.txt and all third-party notices. Existing MIT grants are not revoked. Dataset remains CC BY 4.0, not relicensed as AGPL. Verify all inbound contributions and runtime/build dependency notices (including transitive bundled code, WASM, fonts/assets and solver dependencies); do not assert clearance based only on the root LICENSE.

AGPL sections 1, 4–6, 13: provide the preferred form for modification and all needed build/install/run/modification source and scripts of the covered work; include license and applicable notices, changes and dates. Provide no-charge access to corresponding source of the exact deployed release, including equivalent access alongside the model object download. A generic main-branch link, or exporter source alone, is insufficient. The /licenses application-source link introduced in this candidate identifies the exact build commit; model-specific source is still a HOLD. See https://www.gnu.org/licenses/agpl-3.0.html and https://www.ultralytics.com/license. The latter states its whole-application guidance for derivative works including weights where applicable.

Conservative release checklist:
1. Recover the original June editable checkpoint and training/export configuration or document and substantiate an adequate alternative preferred form for modification of the exact historical artifact. Record starting checkpoint, version, data provenance and rights, any modifications and reproducibility limits. Do not relabel December files or claim byte-exact retraining. A legal review can determine the required source scope; missing files are not automatically independent statutory requirements.
2. Publish sanitized historical notebook / source, training and export scripts/configuration, versioned data attribution and access, and matching editable weights as applicable. Use a stable no-charge release artifact or repository access, with SHA-256 manifest. Preserve CC BY attribution and verify rights before uploading photographs/labels. No API tokens, .env, OAuth secrets, database credentials, personal records, cached labels or private camera captures.
3. Resolve dependency audit and inbound rights. Align root/project/public license notices, preserve original MIT and any ISC permissions that actually applied. Validate the complete corresponding-source archive from a clean checkout. Link the exact release source and model source next to model distribution and prominently from the UI, in both languages.
4. Reuse the historical ONNX, decoder, capture/review, Solver handoff, and hash checks unchanged. Enable bundling only after source/rights closure. Build, type-check, lint, focused and full tests, browser regression and real camera acceptance. Pin same SHA, check anonymous source and model HTTP access, no unintended credentials or data, and rollback. Keep team Preview restricted. Do not merge/promote until the stacked PRs and public-release checks pass.
5. Existing Production main historically contains the old model. Review and remediate its exposure promptly; disabling UI alone does not remove the downloadable asset. Do not make unrelated production changes or assume access restriction cures license obligations.

Owner action: look for June 2, 2026 `runs/pose/train/weights/best.pt` (and associated run, original starting weight, export log). The December artifacts are retained privately as supporting evidence. If original checkpoint is unavailable, obtain a qualified scope review before approving public distribution; retain old model if sufficient corresponding source can be established.

This is an implementation candidate, not a certification of legal compliance or a completed release.
