# AES Scanner model — December 2026

AES が独自に学習した2ポーズ Scanner 用モデル。学習済みチェックポイント、学習設定、再エクスポート手順をここから取得できます。

The AES team fine-tuned Ultralytics YOLOv8n-pose on December 14, 2026. The model locates the seven vertices used by AES to sample the three visible faces in each of two poses. The weights, training configuration and export script for this variant are in this directory.

| Artifact | SHA-256 |
| --- | --- |
| `best.pt`, editable training checkpoint | `5c803a8f362cfd3c413bef286aa724afc632d0c402233b872841c7cff079f882` |
| `public/models/cube_pose.907c468adb96491b.onnx`, deployed model | `907c468adb96491b9718cb74de78dd4487793c649b0b0cc1a5a8ccb045c4e4e0` |

The matching deployment ONNX is stored as `cube_pose.onnx.gz`. The build unpacks and verifies it before serving it.

Create a Python 3.12 environment, install `requirements.txt`, then run `python training/december/export.py`. This produces a new ONNX alongside the checkpoint. AES accepts only the pinned SHA-256 and size. To use modified weights in a derivative build, update the pinned asset identity in `src/lib/release/scannerAsset.ts` and package the corresponding editable source. The recorded ONNX was simplified. The reproducible export command here omits simplification and matched raw outputs exactly on 25 images from the training set. This is an export equivalence check. The recording is not an independent accuracy evaluation.

Training inputs: [Ultralytics 8.4.237](https://github.com/ultralytics/ultralytics/tree/v8.4.237), the Ultralytics `yolov8n-pose.pt` starting model, and [rubiks-pose version 3](https://universe.roboflow.com/nikki-dp5p8/rubiks-pose-2pat0/dataset/3), published by a Roboflow user in workspace `nikki-dp5p8`, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as recorded in the provider's dataset export notices. The provider resized and augmented the source images. AES adapted the model via fine-tuning. Training and validation originally referenced the same images. To reproduce the training setup, point both `train` and `val` in a local dataset config at `train/images`, then pass it to `train.py --data <data.yaml> --initial <yolov8n-pose.pt>`. Use a separate, independently held-out set to evaluate recognition accuracy. The saved recipe does not promise byte-identical retraining. The source offer provides the matching editable weights and links to the original data provider. It does not contain raw photos, labels, or access credentials.

License: [GNU AGPL v3.0 only](../../LICENSE) for the Scanner model and AES release. Upstream and inherited notices are retained. See the [Scanner attribution](../../public/third-party-notices/scanner-model.txt) and application `/licenses` for the source archive and notices.
