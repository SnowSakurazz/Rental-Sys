set -eu
cd "$(dirname "$0")/.."
if command -v tsc >/dev/null; then tsc; elif test -f build/tools/package/bin/tsc; then node build/tools/package/bin/tsc; else echo 'TypeScript compiler unavailable, using precompiled JS'; fi
python3 browser.py
bash build-mac.sh
python3 tests/reliability.py
python3 tests/desktop.py
python3 tests/recent.py
python3 tests/native1.py
python3 tests/forms.py
python3 tests/reports.py
node tests/inline.js
node tests/vault.cjs
node tests/release.cjs
node tests/longterm.cjs
if test -f build/tools/dom.mjs; then node tests/dom.mjs; node tests/lifecycle.mjs; fi
node tests/secure.cjs
node tests/session.cjs
python3 tests/visual.py
python3 tests/portability.py
node build/portability.mjs
python3 tests/portability.py --verify
python3 -m unittest discover -s tests
codesign --verify --strict build/UNIT.app
