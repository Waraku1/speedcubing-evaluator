import { Text } from "@/components/i18n/Locale";
import { NoticePage } from "@/components/notices/NoticePage";
import { scannerAvailable, scannerModelBundled } from "@/lib/release/scannerAsset";

export const metadata = { title: "ライセンス | AES" };

const notices = [
  ["Next.js", "next"], ["React", "react"], ["React DOM", "react-dom"], ["Cube.js", "cubejs"],
  ["@noble/hashes", "hashes"], ["Neon serverless", "serverless"], ["NextAuth.js", "next-auth"],
] as const;

export default function LicensesPage() {
  const commit = process.env.NEXT_PUBLIC_AES_BUILD_COMMIT ?? "";
  const exactSource = /^[a-f0-9]{40}$/i.test(commit) ? `https://github.com/Waraku1/speedcubing-evaluator/tree/${commit}` : null;
  return <NoticePage path="/licenses">
    <p><Text id="licenses.project" /></p>
    <p><a href="/third-party-notices/agpl-3.0.txt" lang="en">AES — GNU AGPL v3.0</a></p>
    <p><a href="/third-party-notices/aes.txt" lang="en">Original AES MIT notice</a></p>
    <section aria-labelledby="aes-source">
      <h2 id="aes-source">ソースコード / Source code</h2>
      {exactSource ? <p><a href={exactSource}>このビルドのアプリケーションソース / Application source for this build</a></p> : <p>このビルドのコミットは未確認です。 / Build commit unavailable.</p>}
      {exactSource && <p><a href={`${exactSource.replace("/tree/", "/blob/")}/docs/legal/SR02_HISTORICAL_SCANNER.md`}>モデルの出典・対応ソースの状況 / Model provenance and source status</a></p>}
    </section>
    <h2><Text id="licenses.dependencies" /></h2>
    <ul>
      {notices.map(([name, file]) => <li key={file}><a href={`/third-party-notices/${file}.txt`} lang="en">{name}</a></li>)}
      {scannerAvailable && <>
        <li><a href="/third-party-notices/onnxruntime.txt" lang="en">ONNX Runtime</a></li>
        <li><a href="/third-party-notices/onnxruntime-third-party.txt" lang="en">ONNX Runtime third-party notices</a></li>
      </>}
    </ul>
    {scannerModelBundled ? <section aria-labelledby="scanner-model-license">
      <h2 id="scanner-model-license">Scanner Model</h2>
      <p><Text id="licenses.modelProvenance" /></p>
      <ul>
        <li><a href="/third-party-notices/scanner-model.txt"><Text id="licenses.modelNotices" /></a></li>
        <li><a href="/third-party-notices/agpl-3.0.txt" lang="en">GNU Affero General Public License v3.0</a></li>
      </ul>
    </section> : <p><Text id="licenses.modelExcluded" /></p>}
  </NoticePage>;
}
