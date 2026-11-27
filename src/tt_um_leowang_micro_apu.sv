// SPDX-License-Identifier: Apache-2.0
`default_nettype none
module tt_um_leowang_micro_apu (
    input  logic       clk,
    input  logic       rst_n,
    input  logic [7:0] ui_in,
    output logic [7:0] uo_out
);
    logic [6:0] divider;
    logic [1:0] enabled, wave;
    logic any_high, both_high;

    always_ff @(posedge clk) begin
        if (!rst_n) begin
            divider <= 7'd0;
            enabled <= 2'b00;
            any_high <= 1'b0;
            both_high <= 1'b0;
        end else begin
            divider <= divider + 7'd1;
            if (ui_in[7:4] == 4'hd)
                enabled <= ui_in[1:0];

            // Capture both PWM thresholds before slot zero of the next frame.
            if (&divider[1:0]) begin
                any_high <= |wave;
                both_high <= &wave;
            end
        end
    end

    for (genvar i = 0; i < 2; i++) begin : voices
        localparam logic [3:0] LOW_COMMAND = 8 + 2*i;
        pulse_voice voice (
            .clk(clk), .rst_n(rst_n), .tick(&divider),
            .enabled(enabled[i]),
            .write_low(ui_in[7:4] == LOW_COMMAND),
            .write_high(ui_in[7:4] == LOW_COMMAND + 4'd1),
            .data(ui_in[3:0]), .wave(wave[i])
        );
    end

    assign uo_out = {divider[1] ? both_high : any_high, 5'b0, wave};
endmodule
`default_nettype wire
