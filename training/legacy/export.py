"""Export a supplied checkpoint. Never label the output as the historical artifact without proof."""
import argparse
from pathlib import Path
from ultralytics import YOLO

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint", type=Path)
    args = parser.parse_args()
    YOLO(str(args.checkpoint.resolve())).export(format="onnx")
