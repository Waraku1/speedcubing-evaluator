"""Rerun the December training recipe on an authorized Roboflow v3 export."""
import argparse
from pathlib import Path

import yaml
from ultralytics import YOLO


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--initial", type=Path, required=True)
    parser.add_argument("--device", default="0")
    args = parser.parse_args()

    config = yaml.safe_load(Path(__file__).with_name("args.yaml").read_text())
    for key in ("task", "mode", "model", "save_dir"):
        config.pop(key, None)
    config.update(data=str(args.data.resolve()), device=args.device)
    YOLO(str(args.initial.resolve())).train(**config)


if __name__ == "__main__":
    main()
