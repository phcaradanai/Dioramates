/**
 * Parameterized Khronos gltf-validator for any A02 body family.
 * Usage: node tools/assets/validate_a02_family.mjs <family>
 */
import fs from "node:fs";
import path from "node:path";
import validator from "gltf-validator";

const family = process.argv[2];
if (!family) {
  console.error("Usage: node tools/assets/validate_a02_family.mjs <family>");
  process.exit(1);
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "../..");
const REPORT_PATH = path.join(ROOT, `assets/creature/variants/${family}/${family}-a02-qa-report.json`);
const OUT_PATH = path.join(ROOT, `assets/creature/variants/${family}/${family}-a02-khronos-report.json`);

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

const variants = [];
for (const v of report.variants) {
  variants.push({ id: v.id, ...(await validateFile(v.glb)) });
}
const parts = [];
for (const p of report.parts) {
  parts.push({ name: p.name, ...(await validateFile(p.glb)) });
}

const totalErrors = [...variants, ...parts].reduce((s, r) => s + r.errors, 0);
const totalWarnings = [...variants, ...parts].reduce((s, r) => s + r.warnings, 0);

fs.writeFileSync(OUT_PATH, JSON.stringify({ family, totalChecked: variants.length + parts.length, totalErrors, totalWarnings, variants, parts }, null, 2));
console.log(JSON.stringify({ family, totalChecked: variants.length + parts.length, totalErrors, totalWarnings }));
for (const r of [...variants, ...parts]) {
  if (r.errors > 0 || r.warnings > 0) {
    console.log("ISSUE:", r.path, "err=", r.errors, "warn=", r.warnings, JSON.stringify(r.messages));
  }
}
process.exit(totalErrors > 0 ? 1 : 0);
