import csv
import tempfile
import unittest
from pathlib import Path
from contract import audit_dataset, check_label


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.config = {"names": ["cube"], "kpt_shape": [7, 3]}
        self.rows = []
        for split in ("train", "val", "test"):
            self.config[split] = f"{split}/images"
            (self.root / split / "images").mkdir(parents=True)
            (self.root / split / "labels").mkdir()
            (self.root / split / "images/a.jpg").write_bytes(split.encode())
            (self.root / split / "labels/a.txt").write_text("0 0.5 0.5 0.8 0.8 " + "0.5 0.5 2 " * 7)
            self.rows.append((split, f"{split}/images/a.jpg", split))
        self.groups = self.root / "groups.csv"

    def audit(self):
        with self.groups.open("w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["split", "image", "group"])
            writer.writerows(self.rows)
        return audit_dataset(self.root, self.config, self.groups)

    def test_valid(self):
        self.assertEqual(len(self.audit()), 3)

    def test_group_leakage(self):
        self.rows[1] = ("val", "val/images/a.jpg", "train")
        with self.assertRaisesRegex(ValueError, "crosses splits"):
            self.audit()

    def test_identical_bytes_leakage(self):
        (self.root / "test/images/a.jpg").write_bytes(b"train")
        with self.assertRaisesRegex(ValueError, "Identical image"):
            self.audit()

    def test_missing_label(self):
        (self.root / "test/labels/a.txt").unlink()
        with self.assertRaisesRegex(ValueError, "Missing or external label"):
            self.audit()

    def test_invalid_keypoint(self):
        f = self.root / "test/labels/a.txt"
        f.write_text("0 0.5 0.5 0.8 0.8 " + "0.5 0.5 3 " * 7)
        with self.assertRaisesRegex(ValueError, "Invalid keypoint"):
            check_label(f)

    def test_missing_test_split(self):
        del self.config["test"]
        with self.assertRaisesRegex(ValueError, "Explicit directory"):
            self.audit()

    def test_wrong_class(self):
        self.config["names"] = ["other"]
        with self.assertRaisesRegex(ValueError, "one cube class"):
            self.audit()

    def test_unlisted_image(self):
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, "Missing, overlapping"):
            self.audit()


if __name__ == "__main__":
    unittest.main()
