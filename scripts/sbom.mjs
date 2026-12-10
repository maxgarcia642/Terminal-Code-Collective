#!/usr/bin/env node
/**
 * sbom.mjs — the bill of materials of every build (docs/PROJECT-PLAN.md,
 * constraint C10 and milestone M0).
 *
 * Runs after `npm run build` and `npm run build:classic` (their postbuild
 * scripts), or alone as `npm run sbom`, and writes build-reports/sbom.cdx.json
 * (CycloneDX 1.5) from three sources:
 * - npm's own SBOM of package-lock.json (`npm sbom`, npm 9.5 or later), read
 *   from the lockfile alone with no network. It marks the development
 *   dependencies, which are not in the built site.
 * - The Python wheels ANALYZE serves (scripts/wheels.mjs), with their pinned
 *   SHA-256 and their licences.
 * - The first-party C++ collective compiled to WebAssembly, with the SHA-256
 *   of the file itself, which must match public/wasm/BUILDINFO.json.
 *
 * scripts/check-licences.mjs checks it against the licence allowlist. The
 * plan names cyclonedx-npm or syft; npm's built-in command writes the same
 * format without a new dependency.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDevelopment } from "./licences.mjs";
import { WHEELS } from "./wheels.mjs";

const licenceEntry = (licence) => (/\s/.test(licence) ? { expression: licence } : { license: { id: licence } });

/** npm's CycloneDX SBOM of the lockfile in `root`, as an object. */
export function npmSbom(root) {
  const args = ["sbom", "--sbom-format", "cyclonedx", "--sbom-type", "application", "--package-lock-only"];
  const big = { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  const cli = process.env.npm_execpath;
  const run =
    cli && /npm-cli\.[cm]?js$/.test(cli)
      ? spawnSync(process.execPath, [cli, ...args], big)
      : spawnSync(`npm ${args.join(" ")}`, { ...big, shell: true });
  if (run.error) throw new Error(`could not start npm: ${run.error.message}`);
  if (run.status !== 0) {
    throw new Error(`npm sbom exited ${run.status}; it needs npm 9.5 or later and package-lock.json\n${run.stderr}`);
  }
  return JSON.parse(run.stdout);
}

/**
 * Add the Python wheels and the first-party WebAssembly to an SBOM, and to
 * the root's dependencies. Returns the components it added.
 */
export function addComponents(sbom, { wheels, wasm, licence, version }) {
  const added = wheels.map((wheel) => {
    const ref = `pkg:pypi/${wheel.name}@${wheel.version}`;
    return {
      "bom-ref": ref,
      type: "library",
      name: wheel.name,
      version: wheel.version,
      scope: "required",
      purl: ref,
      hashes: [{ alg: "SHA-256", content: wheel.sha256 }],
      licenses: [licenceEntry(wheel.license)],
      properties: [{ name: "tcc:served-as", value: `wheels/${wheel.file}` }],
    };
  });
  if (wasm) {
    added.push({
      "bom-ref": `file:${wasm.output}`,
      type: "file",
      name: wasm.output.split("/").pop(),
      version,
      scope: "required",
      description: `${wasm.source}, compiled to WebAssembly`,
      hashes: [{ alg: "SHA-256", content: wasm.sha256 }],
      licenses: [licenceEntry(licence)],
      properties: [
        { name: "tcc:first-party", value: "true" },
        { name: "tcc:source", value: wasm.source },
        { name: "tcc:source-sha256", value: wasm.source_sha256 },
        { name: "tcc:compiler", value: wasm.compiler },
      ],
    });
  }
  sbom.components = [...(sbom.components ?? []), ...added];
  const rootRef = sbom.metadata?.component?.["bom-ref"];
  const rootNode = (sbom.dependencies ?? []).find((node) => node.ref === rootRef);
  if (rootNode) rootNode.dependsOn = [...(rootNode.dependsOn ?? []), ...added.map((c) => c["bom-ref"])];
  if (Array.isArray(sbom.dependencies)) sbom.dependencies.push(...added.map((c) => ({ ref: c["bom-ref"], dependsOn: [] })));
  return added;
}

/**
 * public/wasm/BUILDINFO.json under `root`, with the SHA-256 of the file it
 * describes. Throws when the file is not the one BUILDINFO.json records.
 */
export function wasmInfo(root) {
  const info = JSON.parse(readFileSync(join(root, "public", "wasm", "BUILDINFO.json"), "utf8"));
  const sha256 = createHash("sha256").update(readFileSync(join(root, info.output))).digest("hex");
  if (sha256 !== info.output_sha256) {
    throw new Error(`${info.output} does not match public/wasm/BUILDINFO.json: SHA-256 ${sha256}, recorded ${info.output_sha256}`);
  }
  return { ...info, sha256 };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const sbom = npmSbom(root);
  addComponents(sbom, { wheels: WHEELS, wasm: wasmInfo(root), licence: pkg.license, version: pkg.version });
  const out = join(root, "build-reports", "sbom.cdx.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(sbom, null, 2)}\n`);
  const npm = sbom.components.filter((c) => String(c.purl ?? "").startsWith("pkg:npm/"));
  const dev = npm.filter(isDevelopment).length;
  console.log(
    `sbom: ${relative(root, out)}: ${npm.length} npm packages (${npm.length - dev} shipped, ${dev} development only), ` +
      `${WHEELS.length} Python wheels, 1 first-party WebAssembly module`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (err) {
    console.error(`sbom: ${err.message}`);
    process.exitCode = 1;
  }
}
