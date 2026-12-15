"""Scanner candidate intake; no network access, training, or publication."""
from __future__ import annotations
import csv
import hashlib
import math
from pathlib import Path

SPLITS = ("train", "val", "test")
KEYPOINTS = ("center", "top", "rightUp", "rightDown", "bottom", "leftDown", "leftUp")
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def sha256(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def inside(root: Path, value: str) -> Path:
    p = (root / value).resolve()
    if Path(value).is_absolute() or not p.is_relative_to(root.resolve()):
        raise ValueError(f"Path outside dataset: {value}")
    return p


def check_label(path: Path) -> int:
    count = 0
    for line in path.read_text().splitlines():
        if not line.strip():
            continue
        v = [float(x) for x in line.split()]
        if len(v) != 26 or not all(math.isfinite(x) for x in v):
            raise ValueError(f"Invalid pose label: {path.name}")
        if v[0] != 0 or not all(0 <= x <= 1 for x in v[1:5]) or min(v[3:5]) <= 0:
            raise ValueError(f"Invalid class or bounding box: {path.name}")
        for i in range(5, 26, 3):
            if not (0 <= v[i] <= 1 and 0 <= v[i+1] <= 1 and v[i+2] in (0, 1, 2)):
                raise ValueError(f"Invalid keypoint: {path.name}")
        count += 1
    return count


def audit_dataset(root: Path, config: dict, groups: Path) -> list[dict]:
    root = root.resolve()
    if config.get("kpt_shape") != [7, 3] or config.get("names") not in (["cube"], {0: "cube"}):
        raise ValueError("Expected one cube class and kpt_shape [7, 3]")
    if config.get("nc", 1) != 1:
        raise ValueError("Expected exactly one class")
    with groups.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != ["split", "image", "group"]:
            raise ValueError("Group CSV header must be split,image,group")
        rows = list(reader)
    listed = {}
    group_split = {}
    for row in rows:
        split, name, group = row["split"], row["image"], row["group"]
        if split not in SPLITS or not group.strip():
            raise ValueError("Invalid split or missing source group")
        p = inside(root, name)
        if p in listed:
            raise ValueError("Duplicate image in group manifest")
        if group in group_split and group_split[group] != split:
            raise ValueError(f"Source group crosses splits: {group}")
        group_split[group] = split
        listed[p] = (split, group)
    seen_hash = {}
    records = []
    visited = set()
    for split in SPLITS:
        value = config.get(split)
        if not isinstance(value, str):
            raise ValueError(f"Explicit directory required: {split}")
        image_dir = inside(root, value)
        if not image_dir.is_dir() or image_dir.name != "images":
            raise ValueError(f"Expected images directory for {split}")
        label_dir = image_dir.parent / "labels"
        images = sorted(p for p in image_dir.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_EXT)
        positives = 0
        if not images:
            raise ValueError(f"Empty split: {split}")
        for image in images:
            resolved = image.resolve()
            if resolved in visited or listed.get(resolved, (None,))[0] != split:
                raise ValueError(f"Missing, overlapping or wrong group assignment: {image.name}")
            visited.add(resolved)
            digest = sha256(resolved)
            if digest in seen_hash and seen_hash[digest] != split:
                raise ValueError(f"Identical image crosses splits: {image.name}")
            seen_hash[digest] = split
            label = (label_dir / image.relative_to(image_dir)).with_suffix(".txt")
            if not label.is_file() or not label.resolve().is_relative_to(root):
                raise ValueError(f"Missing or external label: {image.name}")
            positives += check_label(label)
            records.append({"split": split, "image": str(image.relative_to(root)), "group": listed[resolved][1],
                            "image_sha256": digest, "label": str(label.relative_to(root)), "label_sha256": sha256(label)})
        if positives == 0:
            raise ValueError(f"No positive cube annotations in {split}")
    if visited != set(listed):
        raise ValueError("Manifest contains images outside configured splits")
    return records
