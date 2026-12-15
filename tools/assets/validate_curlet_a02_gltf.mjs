/**
 * Run Khronos gltf-validator over all A02 Curlet variant GLBs and standalone modular part GLBs.
 * Usage: node tools/assets/validate_curlet_a02_gltf.mjs
 */
import fs from "node:fs";
import path from "node:path";
import validator from "gltf-validator";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "../..");
const REPORT_PATH = path.join(ROOT, "assets/creature/variants/curlet/curlet-a02-qa-report.json");
const OUT_PATH = path.join(ROOT, "assets/creature/variants/curlet/curlet-a02-khronos-report.json");

const report = JSON.parse(fs.readFileSync(REPORT_PATH, "utf8"));

async function validateFile(relPath) {
  const full = path.join(ROOT, relPath);
  const bytes = fs.readFileSync(full);
  const res = await validator.validateBytes(new Uint8Array(bytes));
  const issues = res.issues || {};
  return {
    path: relPath,
    bytes: bytes.length,
    errors: issues.numErrors || 0,
    warnings: issues.numWarnings || 0,
    infos: issues.numInfos || 0,
    hints: issues.numHints || 0,
    messages: (issues.messages || []).filter((m) => m.severity <= 1),
  };
}

const variantResults = [];
for (const v of report.variants) {
  variantResults.push({ id: v.id, ...(await validateFile(v.glb)) });
}
const partResults = [];
for (const p of report.parts) {
  partResults.push({ name: p.name, ...(await validateFile(p.glb)) });
}

const totalErrors =
  variantResults.reduce((s, r) => s + r.errors, 0) + partResults.reduce((s, r) => s + r.errors, 0);
const totalWarnings =
  variantResults.reduce((s, r) => s + r.warnings, 0) + partResults.reduce((s, r) => s + r.warnings, 0);

const summary = {
  totalChecked: variantResults.length + partResults.length,
  totalErrors,
  totalWarnings,
  variants: variantResults,
  parts: partResults,
};
fs.writeFileSync(OUT_PATH, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ totalChecked: summary.totalChecked, totalErrors, totalWarnings }));
for (const r of [...variantResults, ...partResults]) {
  if (r.errors > 0 || r.warnings > 0) {
    console.log("ISSUE:", r.path, "err=", r.errors, "warn=", r.warnings, JSON.stringify(r.messages));
  }
}
process.exit(totalErrors > 0 ? 1 : 0);
