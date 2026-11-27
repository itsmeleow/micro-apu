`timescale 1ns/1ps
`default_nettype none
module tb_micro_apu;
    reg clk = 0, rst_n = 0;
    reg [7:0] ui_in = 0;
    wire [7:0] uo_out;
    tt_um_leowang_micro_apu dut (.*);
    always #250 clk = ~clk;

    task automatic write_reg(input logic [2:0] address, input logic [3:0] data);
        @(negedge clk);
        ui_in = {1'b1, address, data};
        @(negedge clk);
        ui_in = 0;
    endtask

    task automatic check_tones(input logic [1:0] mask);
        integer last_edge [2];
        integer edges [2];
        logic [1:0] previous;
        previous = uo_out[1:0];
        for (int v = 0; v < 2; v++) begin
            last_edge[v] = 0;
            edges[v] = 0;
        end
        for (int cycle = 0; cycle < 2048; cycle++) begin
            @(negedge clk);
            if ($isunknown(uo_out) || uo_out[6:2] !== 5'd0)
                $fatal(1, "Invalid output %b", uo_out);
            for (int v = 0; v < 2; v++) begin
                if (!mask[v] && uo_out[v]) $fatal(1, "Muted voice %0d high", v);
                if (uo_out[v] != previous[v]) begin
                    if (edges[v] && cycle - last_edge[v] != 128 * (v + 1))
                        $fatal(1, "Voice %0d half-period %0d clocks", v, cycle-last_edge[v]);
                    last_edge[v] = cycle;
                    edges[v]++;
                end
            end
            previous = uo_out[1:0];
        end
        for (int v = 0; v < 2; v++)
            if (mask[v] && edges[v] < 7) $fatal(1, "Voice %0d stopped", v);
    endtask

    task automatic check_all_seeds;
        logic [6:0] seed;
        seed = 7'd1;
        for (int ticks = 1; ticks <= 127; ticks++) begin
            write_reg(5, 0);
            write_reg(0, seed[3:0]);
            write_reg(1, {1'b0, seed[6:4]});
            write_reg(5, 1);
            wait (uo_out[0] === 1'b1);
            @(negedge clk);
            repeat (128 * ticks - 1) begin
                @(negedge clk);
                if (uo_out[0] !== 1'b1) $fatal(1, "Early edge for seed %h", seed);
            end
            @(negedge clk);
            if (uo_out[0] !== 1'b0) $fatal(1, "Late edge for seed %h", seed);
            seed = {seed[0] ^ seed[6], seed[6:1]};
        end
        if (seed != 1) $fatal(1, "Seed table did not close");
    endtask

    initial begin
        $dumpfile("build/voices.vcd");
        $dumpvars(0, tb_micro_apu);
        repeat (2) @(negedge clk);
        if (uo_out !== 0) $fatal(1, "Reset did not silence all outputs");
        rst_n = 1;
        write_reg(3, 4);  // Seed 0x40 is one state before 0x01.
        for (int mask = 1; mask <= 3; mask++) begin
            write_reg(5, mask[3:0]);
            check_tones(mask[1:0]);
        end
        write_reg(5, 0);
        repeat (5) @(negedge clk);
        if (uo_out !== 0) $fatal(1, "All-notes-off failed");
        $dumpoff;
        check_all_seeds();
        $display("PASS: reset, both isolated voices, polyphony, mute, all 127 half-periods");
        $finish;
    end
    initial #600_000_000 $fatal(1, "Watchdog expired");
endmodule
`default_nettype wire
