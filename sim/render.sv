`timescale 1ns/1ps
`default_nettype none
module render;
    reg clk = 0, rst_n = 0;
    reg [7:0] ui_in = 0;
    wire [7:0] uo_out;
    tt_um_leowang_micro_apu dut (.*);
    integer score, capture, clocks, result;

    initial begin
        score = $fopen("build/score.txt", "r");
        capture = $fopen("build/pins.bin", "wb");
        if (!score || !capture) $fatal(1, "Cannot open score or capture");
        #250 clk = 1;
        #250 clk = 0;
        rst_n = 1;
        result = $fscanf(score, "%h %d", ui_in, clocks);
        while (result == 2) begin
            repeat (clocks) begin
                #250 clk = 1;
                #250 clk = 0;
                if ($isunknown(uo_out)) $fatal(1, "Unknown output");
                $fwrite(capture, "%c", uo_out);
            end
            result = $fscanf(score, "%h %d", ui_in, clocks);
        end
        if (!$feof(score)) $fatal(1, "Invalid score");
        $fclose(capture);
        $fclose(score);
        $finish;
    end
endmodule
`default_nettype wire
