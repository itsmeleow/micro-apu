#!/usr/bin/env bash
set -euo pipefail
mkdir -p build/fpga
yosys -p 'read_verilog -sv src/pulse_voice.sv src/tt_um_leowang_micro_apu.sv; synth_ice40 -top tt_um_leowang_micro_apu -json build/fpga/apu.json'
nextpnr-ice40 --up5k --package sg48 --freq 2 --seed 10 --pcf tt/fpga/tt_fpga_fabricfoxv2.pcf --json build/fpga/apu.json --asc build/fpga/apu.asc
icepack build/fpga/apu.asc build/fpga/apu.bin
