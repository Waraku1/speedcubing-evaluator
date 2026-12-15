import { Text } from "@/components/i18n/Locale";
import { NoticePage } from "@/components/notices/NoticePage";
import { scannerModelBundled } from "@/lib/release/scannerAsset";

export const metadata = { title: "Source code and licenses | AES" };

const repository = "https://github.com/Waraku1/aes-public-source";

const notices = [
  ["Next.js", "next"], ["React", "react"], ["React DOM", "react-dom"], ["Cube.js", "cubejs"],
  ["@noble/hashes", "hashes"], ["Neon serverless", "serverless"], ["NextAuth.js", "next-auth"],
] as const;

export default function LicensesPage() {
  const commit = process.env.NEXT_PUBLIC_AES_BUILD_COMMIT ?? "";
  const identified = /^[a-f0-9]{40}$/i.test(commit);
  const snapshot = `snapshot-${commit}`;
  return <NoticePage path="/licenses">
    <p><Text id="licenses.project" /></p>
    <p><a href="/third-party-notices/agpl-3.0.txt" lang="en">AES — GNU AGPL v3.0</a></p>
    <p><a href="/third-party-notices/aes.txt" lang="en">Original AES MIT notice</a></p>
    <section aria-labelledby="aes-source">
      <h2 id="aes-source"><Text id="licenses.source" /></h2>
      {identified ? <>
        <p><a href={`${repository}/tree/${snapshot}`}><Text id="licenses.exact" /></a></p>
        <p><a href={`${repository}/archive/refs/heads/${snapshot}.tar.gz`}><Text id="licenses.archive" /></a></p>
        <p><code>{commit}</code></p>
      </> : <p><Text id="licenses.unidentified" /></p>}
    </section>
    <h2><Text id="licenses.dependencies" /></h2>
    <ul>
      {notices.map(([name, file]) => <li key={file}><a href={`/third-party-notices/${file}.txt`} lang="en">{name}</a></li>)}
      <li><a href="/third-party-notices/onnxruntime.txt" lang="en">ONNX Runtime</a></li>
      <li><a href="/third-party-notices/onnxruntime-third-party.txt" lang="en">ONNX Runtime third-party notices</a></li>
      <li><a href="/third-party-notices/runtime-dependencies.txt" lang="en">Runtime dependency notices</a></li>
    </ul>
    <section aria-labelledby="scanner-model-license">
      <h2 id="scanner-model-license"><Text id="licenses.scannerTitle" /></h2>
      <p><Text id={scannerModelBundled ? "licenses.modelProvenance" : "licenses.modelExcluded"} /></p>
      <p><Text id="licenses.sourceReview" /></p>
      <ul>
        {identified && <li><a href={`${repository}/blob/${snapshot}/docs/legal/SR04_MODEL_SOURCE.md`}><Text id="licenses.provenance" /></a></li>}
        <li><a href="/third-party-notices/scanner-model.txt"><Text id="licenses.modelNotices" /></a></li>
      </ul>
    </section>
  </NoticePage>;
}
