// SPDX-License-Identifier: Apache-2.0
`default_nettype none
module pulse_voice (
    input  logic       clk,
    input  logic       rst_n,
    input  logic       tick,
    input  logic       enabled,
    input  logic       write_low,
    input  logic       write_high,
    input  logic [3:0] data,
    output logic       wave
);
    logic [6:0] seed, timer;
    logic phase, restart;
    wire reload = tick && (restart || timer[6:1] == 6'd0);
    wire [3:0] write_data = rst_n ? data : 4'd0;

    always_ff @(posedge clk) begin
        if (!rst_n || write_low)  seed[3:0] <= write_data;
        if (!rst_n || write_high) seed[6:4] <= write_data[2:0];

        // This LFSR walks all 127 nonzero states. In 128 clocks it advances
        // one net state. The host selects the distance to state one.
        if (reload)
            timer <= seed;
        else
            timer <= {timer[5:0], timer[6] ^ timer[5]};

        // Restart loads the seed on the first enabled tick. Until then the
        // timer can free-run without a reset connection to its seven flops.
        if (!rst_n || !enabled) begin
            phase <= 1'b0;
            restart <= 1'b1;
        end else if (reload) begin
            phase <= ~phase;
            restart <= 1'b0;
        end
    end

    assign wave = enabled & phase;
endmodule
`default_nettype wire
