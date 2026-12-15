# Scanner Model V2 — private candidate generation

Experimental training tooling only. The selected historical V1 and its distribution guard are unchanged. V2 is not authorized for substitution or publication by this branch.

Use Python 3.11+ in a controlled GPU environment (or CPU for smoke training). Install reviewed, mutually compatible pinned versions of Ultralytics, PyTorch, ONNX, ONNX Runtime, NumPy and PyYAML; pass the exact installed Ultralytics version. Use a trusted, lawfully acquired local YOLO pose checkpoint; never load an untrusted .pt file. Keep the initial weight and actual environment record.

## Dataset and geometry

Obtain a lawful, rights-reviewed dataset. `data.yaml` must be located at the dataset root, specify a single `cube` class, `kpt_shape: [7, 3]`, and explicit relative `train`, `val`, `test` image directories with sibling label directories. Labels are normalized YOLO pose rows: class, xywh, seven triples. Negative images must have empty label files. Inspect annotation overlays to confirm exact order: center, top, rightUp, rightDown, bottom, leftDown, leftUp (the existing decoder's image-space order).

Create `groups.csv` with header `split,image,group`. Assign all augmentations, captures from the same original image or scene and correlated variants to a single group and a single split. Include every image. The audit rejects group overlap, exact-byte leakage and malformed labels; it cannot independently infer perceptual duplicates or prove group assignments. Prepare independent held-out cube states and lighting. Do not reuse the historical train=val method.

Create a private `provenance.json` with verified values for `dataset_url`, `dataset_license`, `starting_weights_source`, `grouping_method`, `rights_basis`, and `keypoint_order` (array of the seven names above). These declarations record evidence; they do not establish rights or annotation semantics by themselves.

## Run

From this directory:

```sh
python -m unittest -v test_contract.py
python train_candidate.py --data /private/dataset/data.yaml \
  --groups /private/dataset/groups.csv --initial /private/yolov8n-pose.pt \
  --provenance /private/provenance.json --out /private/new-run \
  --ultralytics-version <exact-installed-version> --device 0 --epochs 20
```

The destination must not exist. Do not put it under a public Git checkout. Preserve the complete run, trusted starting checkpoint, best and last weights, resolved config, source code, dependency version record, data hashes, evaluation metrics, ONNX and SHA256SUMS. Save the original dataset privately with rights evidence and a versioned checksum separately. The environment record is not a fully resolved platform lock: record the interpreter, PyTorch/CUDA platform and exact installation sources as part of the private run.

Immediately archive the run and verify checksums after downloading to an owner-controlled private destination outside the transient workspace. Keep at least two independent copies. Do not store private run logs, photographs, checkpoints or tokens in the public repository. A workspace path alone is not a handoff.

## Acceptance

The script checks a fixed float32 [1,3,640,640] -> [1,26,8400] ONNX contract and a finite CPU inference output. That is not recognition quality, blank-frame rejection, data rights, browser performance or physical acceptance. Verify independent holdouts with the actual Scanner, both physical poses, Solver handoff, and licensing before any model identity or distribution guard changes.

Unit tests exercise dataset checks using synthetic bytes and labels only. No new model training or ONNX export is claimed by this source-only branch.
