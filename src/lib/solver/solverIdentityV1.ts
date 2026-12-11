import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

export function sha256V1(value: string): string {
  return bytesToHex(sha256(utf8ToBytes(value)));
}
