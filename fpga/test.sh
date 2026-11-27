#!/usr/bin/env bash
set -euo pipefail
mkdir -p build/basys3
iverilog -g2012 -s tb_basys3 -o build/basys3/test src/*.sv fpga/uart.sv fpga/serial_bridge.sv fpga/basys3_top.sv fpga/tb_basys3.sv
vvp build/basys3/test
