file mkdir build/basys3
# Vivado requires explicit input net types with default_nettype none.
# Generate equivalent FPGA-only inputs from the verified ASIC sources.
foreach source [glob src/*.sv] {
    set input [open $source r]
    set content [read $input]
    close $input
    regsub -all {input  logic} $content {input  wire } content
    set generated "build/basys3/[file tail $source]"
    set output [open $generated w]
    puts $output $content
    close $output
    read_verilog -sv $generated
}
read_verilog -sv {fpga/uart.sv fpga/serial_bridge.sv fpga/basys3_top.sv}
read_xdc fpga/basys3.xdc
synth_design -top basys3_top -part xc7a35tcpg236-1
opt_design
place_design
phys_opt_design
route_design
report_timing_summary -file build/basys3/timing.rpt
report_utilization -file build/basys3/utilization.rpt
report_drc -file build/basys3/drc.rpt
if {[get_property SLACK [get_timing_paths -delay_type max -max_paths 1]] < 0 ||
    [get_property SLACK [get_timing_paths -delay_type min -max_paths 1]] < 0} {
    error "Timing failed"
}
write_checkpoint -force build/basys3/micro_apu.dcp
write_bitstream -force build/basys3/micro_apu.bit
