# Terminal-Code-Collective
#
# make setup       install the locked dependencies (npm ci) and fetch Pyodide + analysis wheels
# make dev         run the site locally (cross-origin isolated)
# make test        type-check and run the unit tests
# make e2e         build, serve and drive the site in headless Chromium
# make wasm        recompile the C++ collective to WebAssembly (needs zig)
# make generate    rebuild src/codeData.js from ./collectives
# make check-sync  compare ./collectives with a sibling Original-School-Coding
# make rails       the M0 gates of docs/PROJECT-PLAN.md: the AI-free Classic build,
#                  its SBOM and the licence allowlist (CI also runs OSV-Scanner)
#
# Requires: Node 20.19+ or 22.12+ (Vite 8; the unit tests, on Vitest 5, need 22.12+). `make e2e` also needs Playwright with Chromium.

.PHONY: setup dev test e2e wasm generate check-sync sync build rails

setup:
	npm ci
	npm run setup:assets

dev:
	npm run dev

build:
	npm run build

test:
	npm test

rails:
	npm run test:rails
	npm run build:classic
	npm run check:ai-free
	npm run licences

e2e: build
	@npx vite preview --port 4173 --strictPort > .preview.log 2>&1 & echo $$! > .preview.pid; \
	sleep 2; node tests/e2e/live.e2e.mjs; status=$$?; \
	kill $$(cat .preview.pid) 2>/dev/null; rm -f .preview.pid .preview.log; exit $$status

wasm:
	npm run build:wasm

generate:
	@node scripts/generate-codedata.mjs

check-sync:
	@node scripts/check-sync.mjs

sync:
	@node scripts/sync.mjs
	@echo "Now run: make generate"
