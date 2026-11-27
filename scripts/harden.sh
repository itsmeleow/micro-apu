#!/usr/bin/env bash
# Run from the project root after the setup steps in reports/physical_design.md.
set -euo pipefail
tag=${1:-final}
[[ $tag =~ ^[a-zA-Z0-9_-]+$ ]] || exit 2
pdk_dir="$PWD/build/pdk/ciel/sky130/versions/8afc8346a57fe1ab7934ba5a6056ea8b43078e71"
export PATH="$PWD/.venv/bin:$PATH" XDG_CACHE_HOME="$PWD/build/cache" MPLCONFIGDIR="$PWD/build/mpl"
tt/tt_tool.py --create-user-config --pdk sky130A
mkdir -p "runs/$tag"
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    --user "$(id -u):$(id -g)" --tmpfs /tmp -e HOME=/tmp -e QT_QPA_PLATFORM=offscreen \
    -v "$PWD/src:/work/src:ro" -v "$PWD/tt/tech:/work/tt/tech:ro" \
    -v "$pdk_dir:/pdk:ro" -v "$PWD/runs/$tag:/work/run:rw" -w /work \
    ghcr.io/librelane/librelane:3.0.14 librelane --manual-pdk --pdk-root /pdk \
    --pdk sky130A --run-tag "$tag" --force-run-dir /work/run --hide-progress-bar \
    src/config_merged.json 2>&1 | tee "build/$tag-flow.log"
