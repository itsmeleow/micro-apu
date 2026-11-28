SIM ?= icarus
TOPLEVEL_LANG = verilog
TOPLEVEL = tb
COCOTB_TEST_MODULES = test
export PYTHONPATH := $(abspath ../software):$(PYTHONPATH)

ifeq ($(GATES),yes)
SIM_BUILD = sim_build/gl
CELLS = $(PDK_ROOT)/sky130A/libs.ref/sky130_fd_sc_hd/verilog
COMPILE_ARGS += -DGL_TEST -DFUNCTIONAL -DUSE_POWER_PINS -DSIM -DUNIT_DELAY=\#1
NETLIST ?= $(CURDIR)/gate_level_netlist.v
VERILOG_SOURCES = $(CELLS)/primitives.v $(CELLS)/sky130_fd_sc_hd.v $(NETLIST)
else
SIM_BUILD = sim_build/rtl
VERILOG_SOURCES = $(abspath ../src/pulse_voice.sv ../src/tt_um_leowang_micro_apu.sv)
endif
VERILOG_SOURCES += $(CURDIR)/tb.sv
# Icarus selects its waveform encoding with a vvp extended argument.
PLUSARGS += -fst
include $(shell cocotb-config --makefiles)/Makefile.sim
