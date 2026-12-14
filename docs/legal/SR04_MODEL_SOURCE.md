# Historical Scanner model source

## 日本語

AES の大会向けビルドには Scanner モデルを同梱していません。手動入力は引き続き利用できます。ローカルのモデルを選択できる場合は、正規の方法で入手済みのモデルだけを選択してください。アプリはバイト長と SHA-256 を検証します。

既存の ONNX から編集可能な PyTorch の推論モデルを再構成しました。重みを編集・保存し、ONNX として再書き出しできます。当初の BatchNorm の値、最適化器の状態、2026 年 6 月のチェックポイントは復元できていません。再学習は行っていません。モデルの対応ソースおよび権利の審査が完了するまで、モデルとソースパッケージの公開を保留します。

## English

The competition build ships without a Scanner model. Manual cube input remains available. Where local model selection is offered, select an independently and lawfully obtained copy. AES validates its byte length and SHA-256 before use.

| Historical artifact | Identity |
| --- | --- |
| Export revision | `844233fa1b890c0dc5b80eb2079a9e816b06c565` |
| Git blob | `63f77e5df8ae30f9631b04bfcd33386d804548c2` |
| ONNX SHA-256 | `284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e` |
| Architecture | Ultralytics YOLOv8n-pose 8.4.60, opset 20, 640 × 640, seven keypoints |
| Model source status | Prepared for review. Public download is on hold. |

The proposed editable form is a native fused PyTorch model. Load its state with the pinned reconstruction architecture, edit the fused convolution tensors and save a new state dictionary. Re-export the edited state as a **separate** ONNX and run the numerical and Scanner decoder checks with the supplied verification scripts. The experimental SR03 export agreed with the historical model on five synthetic inputs and two photographs. The phase before convolution and BatchNorm fusion, optimizer state and original June checkpoint could not be reconstructed. Exact historical retraining remains unverified.

The owner associated the historical training with the Colab notebook and Roboflow cube pose v3 materials. The ONNX metadata identifies the training configuration path `/content/rubiks-pose-3/data.yaml`. The December artifacts have different weights. Request project dataset access through the owner or the provider and confirm permission for the intended reuse. Dataset attribution and image or label rights must be reviewed before releasing any training material. [Dataset credit and provider access](https://universe.roboflow.com/nikki-dp5p8/rubiks-pose-2pat0/dataset/3)

AGPL-3.0 review must cover the preferred form for modification, the build and use materials for that form, the relevant covered work, matching notices and public access terms. The fused model is technically editable. Whether it satisfies the applicable Corresponding Source scope remains open pending qualified review. [Historical provenance and notices](SR02_HISTORICAL_SCANNER.md) · [AGPL-3.0](../../public/third-party-notices/agpl-3.0.txt)
