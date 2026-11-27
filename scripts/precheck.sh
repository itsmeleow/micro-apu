#!/usr/bin/env bash
# The upstream precheck expects a GDS, LEF and powered netlist with one stem.
set -euo pipefail
root="$PWD"
top=tt_um_leowang_micro_apu
views="runs/final/final"
dest="$root/build/precheck-input"
mkdir -p "$dest" build/precheck-bin build/klayout-home
cp info.yaml "$dest/"
cp "$views/gds/$top.gds" "$views/lef/$top.lef" "$dest/"
cp "$views/pnl/$top.pnl.v" "$dest/$top.v"
export PDK_ROOT="$root/build/precheck-pdk" PDK=sky130A
export KLAYOUT_HOME="$root/build/klayout-home" XDG_CACHE_HOME="$root/build/cache"
export QT_QPA_PLATFORM=offscreen
export PATH="$root/build/precheck-bin:$root/build/precheck-venv/bin:$PATH"
# Run the installed Magic binary from the LibreLane image. Only its reports
# directory needs write access. Keep the official precheck scripts unmodified.
export PRECHECK_INPUT="$dest"
cat > build/precheck-bin/magic <<'WRAPPER'
#!/usr/bin/env bash
set -euo pipefail
here="$(pwd -P)"
exec docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
    --user "$(id -u):$(id -g)" --tmpfs /tmp -e HOME=/tmp -e PDK_ROOT -e PDK \
    -v "$PDK_ROOT:$PDK_ROOT:ro" -v "$PRECHECK_INPUT:$PRECHECK_INPUT:ro" \
    -v "$here:$here:ro" -v "$here/reports:$here/reports:rw" -w "$here" \
    ghcr.io/librelane/librelane:3.0.14 magic "$@"
WRAPPER
chmod +x build/precheck-bin/magic
cd -P tt/precheck
python precheck.py --gds "$dest/$top.gds" --tech sky130A 2>&1 | tee "$root/build/precheck.log"
