# AES-10 Scanner distribution

Scanner remains a first-class AES feature. AES-10 retains the usability improvements to capture, review, mirror controls, diagnostics, cancellation and Solver handoff. The owner has authorized use and distribution of the model identified below. The default build continues to ship without the model. The Scanner-enabled release candidate is for local development and verification, with production publication awaiting release approval. [Scanner usability](product-usability-v1.md#scanner)

## Owner confirmation and artifact evidence

**Owner confirmation.** The owner states that the AES development team independently trained the model and has the rights to use and distribute it. This is the owner’s provenance and rights statement.

**Verified artifact.** The historical commits `844233fa1b890c0dc5b80eb2079a9e816b06c565` and `d73111ce1df565c9ff7702ea06a321e13c303afe` record the same Git blob `63f77e5df8ae30f9631b04bfcd33386d804548c2` at `public/models/cube_pose.284726d2638cc8ba.onnx`. Its 12,770,043 bytes match the manifest’s SHA-256 `284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e`. The ONNX has embedded weights and identifies Ultralytics YOLOv8n-pose, version 8.4.60, with author `Ultralytics` and license `AGPL-3.0 License`. The upstream exporter assigns those author and license fields. The Git and ONNX evidence establishes the artifact’s identity and recorded export metadata. [Asset manifest](../src/lib/release/scannerAsset.ts) · [Pinned upstream exporter](https://github.com/ultralytics/ultralytics/blob/af47b4ba67a9122e106d5e9529c6bf42d3220c67/ultralytics/engine/exporter.py#L702-L710)

The reviewed repository history did not provide model-specific training or export source, the editable training checkpoint, training-data provenance and terms, any starting checkpoint identity, or alternate license terms for this artifact. The unrelated `cube_image.png` stays excluded. The candidate uses the historical model bytes without retraining or quantization. Physical recognition measurements are the basis for deciding whether either change is needed.

## AGPL-3.0 and publication

The candidate follows the upstream AGPL notice for the model. Independently training the model does not resolve obligations attached to upstream code, any inherited weights, or other covered parts. The release candidate includes the model attribution and complete AGPL-3.0 text, including the Free Software Foundation copyright notice for the license itself. The shipped text is byte-identical to the GNU and pinned Ultralytics license files. The Scanner-enabled `/licenses` page links both notices and retains the separate ONNX Runtime MIT license with Microsoft’s copyright notice and the runtime’s third-party notices. [Scanner model notice](../public/third-party-notices/scanner-model.txt) · [Shipped AGPL-3.0 text](../public/third-party-notices/agpl-3.0.txt) · [Pinned upstream license](https://github.com/ultralytics/ultralytics/blob/af47b4ba67a9122e106d5e9529c6bf42d3220c67/LICENSE) · [ONNX Runtime MIT license](../public/third-party-notices/onnxruntime.txt)

| Provision | Before publishing an AGPL-covered Scanner artifact |
| --- | --- |
| §§4–5, notices and scope | Preserve applicable upstream copyright, license and warranty notices, include the full license, and record modifications and dates where required. Confirm which parts of the model, Scanner and application form the covered work and meet §5’s licensing and notice requirements for that scope. |
| §§1 and 6, Corresponding Source | Identify the preferred form for modifying the exact distributed artifact and the source and scripts needed to generate, install, run and modify the covered work. Establish the applicable model-specific materials, including training and export code/configuration, modifications, editable weights or checkpoints and exact upstream inputs. Verify data provenance, permissions and what is required to reproduce the artifact. If serving the ONNX via `/models/` under §6(d), provide equivalent no-charge access to the Corresponding Source and a clear direction next to the object download if source is on another server. The pinned upstream repository identifies the exporter but does not establish a complete source package for this model. |
| §13, remote interaction | Assess whether users remotely interact with a modified covered program. If §13 applies, make a prominent offer for no-charge network access to its Corresponding Source. Browser-local inference still involves downloading the ONNX, so the distribution under §6 needs its own review. |

Model-specific Corresponding Source and the scope of the required notices and source offer remain unresolved. Resolve both before external publication, or document alternate terms that cover this exact artifact and distribution. Obtain release approval before changing production flags, merging or deploying. [GNU AGPL-3.0, §§1, 4–6 and 13](https://www.gnu.org/licenses/agpl-3.0.html) · [Ultralytics licensing](https://www.ultralytics.com/license)

## Reproduce the builds

Use separate worktrees of the same revision, install dependencies with the pinned lockfile, and leave `AES_SERVER_COMPUTATION` unset. In a clean worktree, `pnpm build` with `AES_SCANNER_DISTRIBUTION` unset produces the default model-disabled build. The default build refuses staged public ONNX files.

In the local Scanner-enabled worktree, stage the exact historical model, then set the flag at build and startup. The staging command verifies the length and SHA-256 before writing. With a shallow clone, retrieve the pinned historical commit or pass the path to a local copy of the authorized artifact as `pnpm scanner:stage /path/to/cube_pose.284726d2638cc8ba.onnx`. The model is ignored by Git and the enabled build checks its identity again.

```sh
pnpm scanner:stage
AES_SCANNER_DISTRIBUTION=1 pnpm build
AES_SCANNER_DISTRIBUTION=1 pnpm start --hostname 127.0.0.1 --port 3011
```

## Candidate verification

Both production Webpack builds ran from `5dcda064179d43f8508da0555ba4dc13f84db90b` on localhost. Type-check, targeted lint and 29 focused unit and integration tests passed. The staging and build checks refused a missing model, a wrong-sized model, a same-size model with a different digest, and a default build with the verified model present.

The model-disabled build passed six Chromium checks and returned HTTP 404 for the ONNX. The Scanner-enabled build served the exact 12,770,043 bytes, exposed Scanner navigation and linked the independently verified license and attribution. Fourteen Scanner Chromium checks passed in the first run, including the real ONNX and WASM startup with a synthetic camera. One inference timing assertion missed its threshold during concurrent browser runs and passed when rerun on its own. Both builds returned 404 for `cube_image.png` and 503 for the disabled computation APIs. The run did not measure recognition accuracy with a physical camera.
