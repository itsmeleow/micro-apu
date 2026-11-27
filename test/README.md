# Verification

Run commands from the repository root. See the [development setup](../README.md#development-and-verification) for dependencies.

| Command | Coverage |
|---|---|
| `make check` | RTL lint, both simulation suites, host software tests and audio rendering |
| `make rtl` | Cocotb comparison with the independent Python cycle model |
| `make sv` | Self-checking SystemVerilog tests, including all 127 half-periods |
| `make host` | Python model, host protocol and Studio logic |
| `make audio` | RTL-derived WAV and numerical pitch checks |
| `make gates` | Cocotb against the hardened netlist with SKY130 cell models |

`make sv` writes `build/voices.vcd`; `make waves` opens it in GTKWave.

Gate-level tests require a completed local hardening run. The default paths are `runs/final/final/pnl/tt_um_leowang_micro_apu.pnl.v` for the powered netlist and `build/pdk` for the PDK. RTL and host tests do not require physical-design tools.

The Basys 3 controller has a separate UART regression: `bash fpga/test.sh`. See the [FPGA guide](../fpga/README.md) for its coverage and build requirements.
