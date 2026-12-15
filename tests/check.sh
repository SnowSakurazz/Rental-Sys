set -e
python3 browser.py
bash build-mac.sh
python3 tests/reliability.py
python3 tests/desktop.py
python3 tests/forms.py
node tests/inline.js
python3 tests/visual.py
python3 tests/portability.py
node build/portability.mjs
python3 tests/portability.py --verify
python3 -m unittest discover -s tests
codesign --verify --strict build/UNIT.app
