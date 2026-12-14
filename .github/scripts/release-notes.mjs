// Prints the CHANGELOG.md section of one version (the release notes).
// Usage: node .github/scripts/release-notes.mjs 1.0.0 > notes.md
import fs from "node:fs";

const version = process.argv[2];
const changelog = fs.readFileSync(new URL("../../CHANGELOG.md", import.meta.url), "utf8");
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const match = new RegExp(`^## \\[${escaped}\\][^\\n]*\\n([\\s\\S]*?)(?=^## \\[|^\\[[^\\]]+\\]: )`, "m").exec(changelog);
if (!match || !match[1].trim()) {
  console.error(`CHANGELOG.md has no section for version ${version}. Add "## [${version}] - YYYY-MM-DD" with the changes.`);
  process.exit(1);
}
process.stdout.write(`${match[1].trim()}\n\n**Full changelog:** [CHANGELOG.md](https://github.com/${process.env.GITHUB_REPOSITORY ?? "eladlevy860/cv-builder"}/blob/v${version}/CHANGELOG.md)\n`);
