// SPDX-License-Identifier: Apache-2.0
`default_nettype none
`timescale 1ns/1ps
module tb;
    reg clk, rst_n;
    reg [7:0] ui_in;
    wire [7:0] uo_out;
`ifdef GL_TEST
    supply1 vpwr;
    supply0 vgnd;
`endif

    tt_um_leowang_micro_apu user_project (
`ifdef GL_TEST
        .VPWR(vpwr), .VGND(vgnd),
`endif
        .clk(clk), .rst_n(rst_n), .ui_in(ui_in), .uo_out(uo_out)
    );

    initial begin
        $dumpfile("tb.fst");
        $dumpvars(1, tb);
    end
endmodule
`default_nettype wire
