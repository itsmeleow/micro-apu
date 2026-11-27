// SPDX-License-Identifier: Apache-2.0
`default_nettype none
module basys3_top (
    input wire clk, btnC, RsRx,
    output wire RsTx,
    output wire [7:0] JA,
    output wire [2:0] led
);
    (* ASYNC_REG = "TRUE" *) logic [1:0] reset_sync = 2'b11;
    logic [7:0] startup = 0;
    wire reset = reset_sync[1] || !(&startup);
    always_ff @(posedge clk) begin
        reset_sync <= {reset_sync[0], btnC};
        if (!(&startup)) startup <= startup + 1'b1;
    end
    // 100 MHz board oscillator to the exact 2 MHz ASIC clock.
    logic [5:0] divider = 0;
    logic apu_clock_raw = 0;
    wire apu_clock;
    always_ff @(posedge clk) begin
        if (divider == 49) begin divider <= 0; apu_clock_raw <= 0; end
        else begin
            divider <= divider + 1'b1;
            if (divider == 24) apu_clock_raw <= 1;
        end
    end
    BUFG clock_buffer (.I(apu_clock_raw), .O(apu_clock));
    wire [7:0] received, transmit, bus_data;
    wire receive_valid, receive_error, transmit_valid, transmit_busy, armed;
    uart serial (.clk(clk), .reset(reset), .rx(RsRx), .tx(RsTx), .*);
    serial_bridge bridge (.clk(clk), .reset(reset), .bus_slot(divider == 49), .*);
    tt_um_leowang_micro_apu apu (.clk(apu_clock), .rst_n(!reset), .ui_in(bus_data), .uo_out(JA));
    assign led = {armed, JA[1:0]};
endmodule
`default_nettype wire
