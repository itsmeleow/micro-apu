// SPDX-License-Identifier: Apache-2.0
`default_nettype none
module uart #(
    parameter integer CLOCKS_PER_BIT = 868
) (
    input wire clk, reset, rx,
    output logic [7:0] received,
    output logic receive_valid, receive_error,
    input wire [7:0] transmit,
    input wire transmit_valid,
    output wire transmit_busy,
    output wire tx
);
    (* ASYNC_REG = "TRUE" *) logic [1:0] rx_sync = 2'b11;
    logic [3:0] rx_bit = 0, tx_bits = 0;
    logic [15:0] rx_count = 0, tx_count = 0;
    logic [7:0] rx_shift;
    logic [9:0] tx_shift = 10'h3ff;
    assign tx = tx_shift[0];
    assign transmit_busy = tx_bits != 0;
    always_ff @(posedge clk) begin
        rx_sync <= {rx_sync[0], rx};
        receive_valid <= 0;
        receive_error <= 0;
        if (reset) begin
            rx_bit <= 0;
            tx_bits <= 0;
            tx_shift <= 10'h3ff;
        end else begin
            if (rx_bit == 0) begin
                if (!rx_sync[1]) begin
                    rx_count <= 16'(CLOCKS_PER_BIT / 2 - 1);
                    rx_bit <= 1;
                end
            end else if (rx_count != 0) rx_count <= rx_count - 1'b1;
            else begin
                rx_count <= 16'(CLOCKS_PER_BIT - 1);
                if (rx_bit == 1) begin
                    if (rx_sync[1]) rx_bit <= 0;
                    else rx_bit <= 2;
                end else if (rx_bit <= 9) begin
                    rx_shift <= {rx_sync[1], rx_shift[7:1]};
                    rx_bit <= rx_bit + 1'b1;
                end else begin
                    received <= rx_shift;
                    receive_valid <= rx_sync[1];
                    receive_error <= !rx_sync[1];
                    rx_bit <= 0;
                end
            end
            if (tx_bits == 0) begin
                if (transmit_valid) begin
                    tx_shift <= {1'b1, transmit, 1'b0};
                    tx_bits <= 10;
                    tx_count <= 16'(CLOCKS_PER_BIT - 1);
                end
            end else if (tx_count != 0) tx_count <= tx_count - 1'b1;
            else begin
                tx_shift <= {1'b1, tx_shift[9:1]};
                tx_count <= 16'(CLOCKS_PER_BIT - 1);
                tx_bits <= tx_bits - 1'b1;
            end
        end
    end
endmodule
`default_nettype wire
