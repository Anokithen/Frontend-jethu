import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const hash = createHash("sha256");
// Changes to the app or offline shell always produce a fresh worker/cache version.
async function digest(directory) {
  for (const entry of (await readdir(path.join(root, directory), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = path.join(directory, entry.name);
    if (relative === "public/sw.js") continue;
    if (entry.isDirectory()) await digest(relative);
    else if (entry.isFile()) hash.update(relative).update(await readFile(path.join(root, relative)));
  }
}
for (const directory of ["app", "components", "lib", "public", "pwa"]) await digest(directory);
for (const file of ["package-lock.json", "next.config.ts"]) hash.update(await readFile(path.join(root, file)));
const version = hash.digest("hex").slice(0, 16);
const template = await readFile(path.join(root, "pwa/sw.js"), "utf8");
await writeFile(path.join(root, "public/sw.js"), template.replace("__PWA_VERSION__", version));
console.log(`PWA worker prepared (${version}).`);
