#!/usr/bin/env bash
set -euo pipefail
mkdir -p build/basys3
vivado -mode batch -source fpga/build.tcl -log build/basys3/vivado.log -journal build/basys3/vivado.jou
