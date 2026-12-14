# Historical training procedure — recovered notebook, not a verified original run

Owner confirmed the submitted Colab notebook relates to historical model training. The historical ONNX was exported June 2, 2026, with Ultralytics 8.4.60. The submitted notebook's execution and checkpoints date December 14, 2026. The steps below transcribe the notebook's procedure, not exact June hyperparameter evidence.

1. Obtain dataset rubiks-pose version 3 from https://universe.roboflow.com/nikki-dp5p8/rubiks-pose-2pat0/dataset/3 (workspace nikki-dp5p8, project rubiks-pose-2pat0, CC BY 4.0). Keep provider notices. Dataset archive describes 297 YOLOv8 pose images, EXIF auto-orientation, 640x640 fill/center crop, three versions with random brightness +/-15%. Obtain permissions for any third-party rights. Keep credentials out of files.
2. Notebook loaded `YOLO('yolov8n-pose.pt')`, set validation path to training images, trained 20 epochs at 640 pixels on GPU device 0. The shared train/val split is a historical limitation, not independent validation. The exact June starting checkpoint and editable trained checkpoint have not been recovered.
3. Notebook attempted export from a hard-coded train-2 path; actual run path can differ. The script below accepts an explicit checkpoint and dataset config. June exporter version 8.4.60 is verified by ONNX metadata, not the original training dependency lock.
4. Do not replace the pinned June ONNX with outputs of this procedure. Retraining is not authorized for this release and does not guarantee identical weights.

License: dataset CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); YOLO code/weights AGPL-3.0 (https://www.ultralytics.com/license); original AES MIT notices retained. Provider: Roboflow user, project rubiks-pose v3; do not invent a personal author name. Adaptations: preprocessing/augmentation by provider, local validation configuration and model training by AES team.
