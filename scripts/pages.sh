#!/usr/bin/env bash
set -euo pipefail
mkdir -p build/site/layout
cp web/index.html web/*.mjs web/*.css web/*.json web/*.mid build/site/
rm -f build/site/*.test.mjs
cp tt_submission/*.gds build/site/layout/tinytapeout.gds
cp tt_submission/*.oas build/site/layout/tinytapeout.oas
cp web/layout.html build/site/layout/index.html
touch build/site/.nojekyll
