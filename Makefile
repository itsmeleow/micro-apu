TOP = tt_um_leowang_micro_apu
RTL = src/pulse_voice.sv src/$(TOP).sv
export PATH := $(CURDIR)/.venv/bin:$(PATH)
.PHONY: lint rtl gates sv waves audio host check studio

lint:
	verilator --lint-only -Wall --top-module $(TOP) $(RTL)

rtl:
	$(MAKE) -C test
	python -m cocotb_tools.check_results test/results.xml

gates:
	$(MAKE) -C test GATES=yes PDK_ROOT=$(CURDIR)/build/pdk NETLIST=$(CURDIR)/runs/final/final/pnl/$(TOP).pnl.v
	python -m cocotb_tools.check_results test/results.xml

build:
	mkdir -p $@

sv: | build
	iverilog -g2012 -s tb_micro_apu -o build/bench $(RTL) sim/tb_micro_apu.sv
	vvp build/bench

waves: sv
	gtkwave build/voices.vcd

audio: | build
	python3 software/render.py score
	iverilog -g2012 -s render -o build/render $(RTL) sim/render.sv
	vvp build/render
	python3 software/render.py wav

host:
	python3 -m unittest discover -s software -p 'test_*.py'
	node --test web/*.test.mjs

check: lint sv rtl host audio

studio:
	python3 -m http.server 8000 --bind 127.0.0.1 --directory web
