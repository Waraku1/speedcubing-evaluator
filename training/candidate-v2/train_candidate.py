"""Train a distinct private Scanner candidate; never stage or publish it."""
from __future__ import annotations
import argparse
import importlib.metadata as md
import json
import shutil
import sys
from pathlib import Path
from contract import KEYPOINTS, audit_dataset, sha256


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", type=Path, required=True)
    p.add_argument("--groups", type=Path, required=True)
    p.add_argument("--initial", type=Path, required=True)
    p.add_argument("--provenance", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--ultralytics-version", required=True)
    p.add_argument("--device", required=True)
    p.add_argument("--epochs", type=int, default=20)
    p.add_argument("--seed", type=int, default=2026)
    a = p.parse_args()
    import yaml
    import numpy as np
    import onnxruntime as ort
    from ultralytics import YOLO
    if md.version("ultralytics") != a.ultralytics_version:
        raise ValueError("Installed Ultralytics version differs from the requested pin")
    if a.epochs < 1 or a.initial.suffix != ".pt" or not a.initial.is_file():
        raise ValueError("Explicit local starting checkpoint and positive epochs required")
    provenance = json.loads(a.provenance.read_text())
    for key in ("dataset_url", "dataset_license", "starting_weights_source", "grouping_method", "rights_basis"):
        if not isinstance(provenance.get(key), str) or not provenance[key].strip():
            raise ValueError(f"Missing provenance field: {key}")
    if provenance.get("keypoint_order") != list(KEYPOINTS):
        raise ValueError("Confirm exact Scanner V1 annotation order before training")
    root = a.data.resolve().parent
    config = yaml.safe_load(a.data.read_text())
    records = audit_dataset(root, config, a.groups)
    out = a.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    # Keep the original and the resolved configuration separate. Entire run is private.
    shutil.copyfile(a.data, out / "data-original.yaml")
    shutil.copyfile(a.groups, out / "source-groups.csv")
    shutil.copyfile(a.provenance, out / "provenance.json")
    shutil.copyfile(a.initial, out / "starting.pt")
    for name in ("contract.py", "train_candidate.py"):
        shutil.copyfile(Path(__file__).parent / name, out / name)
    (out / "dataset-manifest.json").write_text(json.dumps(records, indent=2) + "\n")
    config = {key: config[key] for key in ("train", "val", "test", "names", "kpt_shape")}
    config["path"] = str(root)
    # Do not forward arbitrary dataset YAML keys such as executable download hooks.
    (out / "data-resolved.yaml").write_text(yaml.safe_dump(config, sort_keys=False))
    env = {"python": sys.version, "packages": sorted([d.metadata["Name"] + "==" + d.version for d in md.distributions() if d.metadata.get("Name")])}
    (out / "environment.json").write_text(json.dumps(env, indent=2) + "\n")
    model = YOLO(str(out / "starting.pt"), task="pose")
    model.train(data=str(out / "data-resolved.yaml"), project=str(out), name="run", exist_ok=False,
                epochs=a.epochs, seed=a.seed, deterministic=True, imgsz=640, device=a.device,
                workers=0, fliplr=0.0, flipud=0.0, mosaic=0.0, mixup=0.0)
    best = Path(model.trainer.best)
    if not best.is_file():
        raise RuntimeError("Training did not produce best.pt")
    shutil.copyfile(best, out / "best.pt")
    trained = YOLO(str(out / "best.pt"), task="pose")
    # Test split is for evaluation only; not used for checkpoint selection.
    metrics = trained.val(data=str(out / "data-resolved.yaml"), split="test", imgsz=640,
                          device=a.device, project=str(out), name="test-evaluation", exist_ok=False)
    (out / "test-metrics.json").write_text(json.dumps(metrics.results_dict, default=float, indent=2) + "\n")
    exported = Path(trained.export(format="onnx", imgsz=640, batch=1, dynamic=False, simplify=False,
                                   opset=20, nms=False, device="cpu", half=False))
    target = out / "best.onnx"
    if exported.resolve() != target.resolve():
        shutil.copyfile(exported, target)
    session = ort.InferenceSession(str(target), providers=["CPUExecutionProvider"])
    ins, outs = session.get_inputs(), session.get_outputs()
    if len(ins) != 1 or len(outs) != 1 or ins[0].shape != [1, 3, 640, 640] or outs[0].shape != [1, 26, 8400] or ins[0].type != "tensor(float)" or outs[0].type != "tensor(float)":
        raise RuntimeError("Candidate does not match the existing Scanner tensor contract")
    result = session.run(None, {ins[0].name: np.zeros((1, 3, 640, 640), dtype=np.float32)})[0]
    if result.shape != (1, 26, 8400) or not np.isfinite(result).all():
        raise RuntimeError("Nonfinite or invalid runtime output")
    (out / "candidate.json").write_text(json.dumps({"status": "PRIVATE_TENSOR_CONTRACT_PASS_ONLY", "input": ins[0].shape, "output": outs[0].shape, "keypoint_order": list(KEYPOINTS), "onnx_sha256": sha256(target), "onnx_bytes": target.stat().st_size, "checkpoint_sha256": sha256(out / "best.pt")}, indent=2) + "\n")
    files = sorted(f for f in out.rglob("*") if f.is_file() and f.name != "SHA256SUMS")
    (out / "SHA256SUMS").write_text("".join(f"{sha256(f)}  {f.relative_to(out)}\n" for f in files))
    print("Private candidate created; independent recognition, rights, browser and camera acceptance remain required.")


if __name__ == "__main__":
    main()
