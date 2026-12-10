/**
 * wheels.mjs — the pure-Python wheels the ANALYZE button needs (lizard and its
 * two dependencies), pinned by version and SHA-256.
 *
 * scripts/fetch-wheels.mjs downloads and checks them; scripts/sbom.mjs lists
 * them in the build's SBOM, and scripts/check-licences.mjs checks the licence
 * each one carries here. pathspec is MPL-2.0 and is served unchanged, which is
 * the only way docs/PROJECT-PLAN.md (M0) allows an MPL-2.0 file to ship.
 */
export const WHEELS = [
  {
    name: "lizard",
    version: "1.26.1",
    file: "lizard-1.26.1-py2.py3-none-any.whl",
    sha256: "344e2bfb1b41d31207223ba844fac1f84da80053edf901b3df4ee051b152d0f5",
    license: "MIT",
  },
  {
    name: "pygments",
    version: "2.21.0",
    file: "pygments-2.21.0-py3-none-any.whl",
    sha256: "2363c69b61c4a97c838da3b130dcd6468f4848992b21a82f2a63ec34377137d9",
    license: "BSD-2-Clause",
  },
  {
    name: "pathspec",
    version: "1.1.1",
    file: "pathspec-1.1.1-py3-none-any.whl",
    sha256: "a00ce642f577bf7f473932318056212bc4f8bfdf53128c78bbd5af0b9b20b189",
    license: "MPL-2.0",
  },
];
