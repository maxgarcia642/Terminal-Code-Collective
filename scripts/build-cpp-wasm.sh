#!/usr/bin/env bash
# build-cpp-wasm.sh — compile the C++ collective to WebAssembly (WASI) so it
# runs in the browser with real, blocking cin.
#
# Uses zig's bundled clang, libc++ and wasi-libc, installed with
#   pip install ziglang      (or any zig >= 0.13 on PATH)
#
# The output is committed (public/wasm/), because the hosting build has no
# compiler. BUILDINFO.json records the source hash, so `npm run test` can fail
# when the committed binary no longer matches the source it claims to come from.
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=collectives/garcia_cpp_collective.cpp
OUT=public/wasm/cpp_collective.wasm

if command -v zig >/dev/null 2>&1; then ZIG=(zig); else ZIG=(python3 -m ziglang); fi

"${ZIG[@]}" c++ -target wasm32-wasi -Os -std=c++17 -fno-exceptions -s -o "$OUT" "$SRC"

# Linux and Git for Windows have sha256sum; macOS has shasum instead.
sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1
}

src_sha=$(sha256 "$SRC")
out_sha=$(sha256 "$OUT")
zig_ver=$("${ZIG[@]}" version)
cat > public/wasm/BUILDINFO.json <<JSON
{
  "source": "$SRC",
  "source_sha256": "$src_sha",
  "output": "$OUT",
  "output_sha256": "$out_sha",
  "compiler": "zig $zig_ver c++ -target wasm32-wasi -Os -std=c++17 -fno-exceptions -s"
}
JSON
echo "built $OUT ($(wc -c < "$OUT") bytes) from $SRC"
