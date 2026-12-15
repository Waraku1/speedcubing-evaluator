"""Export the editable December checkpoint as an AES-compatible ONNX."""
from pathlib import Path

from ultralytics import YOLO

checkpoint = Path(__file__).with_name("best.pt")
YOLO(str(checkpoint)).export(
    format="onnx",
    imgsz=640,
    batch=1,
    opset=18,
    dynamic=False,
    simplify=False,
    device="cpu",
)
