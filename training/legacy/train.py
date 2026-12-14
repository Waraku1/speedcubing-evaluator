"""Historical notebook procedure, not a verified reproduction of the June checkpoint."""
import argparse
from pathlib import Path
import yaml
from ultralytics import YOLO

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--initial", required=True, type=Path)
    parser.add_argument("--device", default="0")
    parser.add_argument("--project", required=True, type=Path)
    args = parser.parse_args()
    # Explicitly preserve historical train=val behavior; never treat metrics as holdout.
    cfg = yaml.safe_load(args.data.read_text())
    cfg["path"] = str(args.data.resolve().parent)
    cfg["train"] = "train/images"
    cfg["val"] = "train/images"
    args.project.mkdir(parents=True, exist_ok=True)
    cfg_path = args.project.resolve() / "historical_data.yaml"
    cfg_path.write_text(yaml.safe_dump(cfg, sort_keys=False))
    YOLO(str(args.initial.resolve())).train(data=str(cfg_path), epochs=20,
        imgsz=640, device=args.device, project=str(args.project.resolve()))

if __name__ == "__main__":
    main()
