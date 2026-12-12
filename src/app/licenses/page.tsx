import { Text } from "@/components/i18n/Locale";
import { NoticePage } from "@/components/notices/NoticePage";
import { scannerAvailable } from "@/lib/release/scannerAsset";

export const metadata = { title: "ライセンス | AES" };

const notices = [
  ["Next.js", "next"], ["React", "react"], ["React DOM", "react-dom"], ["Cube.js", "cubejs"],
  ["@noble/hashes", "hashes"], ["Neon serverless", "serverless"], ["NextAuth.js", "next-auth"],
] as const;

export default function LicensesPage() {
  return <NoticePage path="/licenses">
    <p><Text id="licenses.project" /></p>
    <p><a href="/third-party-notices/aes.txt" lang="en">AES LICENSE</a></p>
    <h2><Text id="licenses.dependencies" /></h2>
    <ul>
      {notices.map(([name, file]) => <li key={file}><a href={`/third-party-notices/${file}.txt`} lang="en">{name}</a></li>)}
      {scannerAvailable && <>
        <li><a href="/third-party-notices/onnxruntime.txt" lang="en">ONNX Runtime</a></li>
        <li><a href="/third-party-notices/onnxruntime-third-party.txt" lang="en">ONNX Runtime third-party notices</a></li>
      </>}
    </ul>
    <p><Text id={scannerAvailable ? "licenses.modelSeparate" : "licenses.modelExcluded"} /></p>
  </NoticePage>;
}
