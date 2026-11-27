// SPDX-License-Identifier: Apache-2.0
`default_nettype none
module serial_bridge #(
    parameter integer TIMEOUT_CLOCKS = 75000000
) (
    input wire clk, reset, bus_slot,
    input wire [7:0] received,
    input wire receive_valid, receive_error,
    output logic [7:0] bus_data,
    output logic armed,
    output wire [7:0] transmit,
    output wire transmit_valid,
    input wire transmit_busy
);
    logic [7:0] words [0:7];
    logic [4:0] length;
    logic [7:0] command;
    logic [3:0] high_nibble;
    logic invalid;
    logic [3:0] pending;
    logic [2:0] read_index;
    logic mute_pending;
    logic [26:0] watchdog;
    logic [39:0] reply;
    logic [2:0] reply_left;
    // UART accepts a byte on this edge. Wait for busy before offering another.
    logic tx_wait;
    assign transmit = reply[7:0];
    assign transmit_valid = reply_left != 0 && !transmit_busy && !tx_wait;
    wire digit = received >= "0" && received <= "9";
    wire lower = received >= "a" && received <= "f";
    wire upper = received >= "A" && received <= "F";
    wire [7:0] hex_value = digit ? received - "0" : lower ? received - "a" + 8'd10 : received - "A" + 8'd10;
    wire [7:0] word_value = {high_nibble, hex_value[3:0]};
    wire legal_word = (word_value >= 8'h80 && word_value <= 8'hbf) ||
                     (word_value >= 8'hd0 && word_value <= 8'hd3);
    wire newline = receive_valid && received == 10;
    wire handshake = newline && !invalid && length == 1 && command == "?";
    wire heartbeat = newline && !invalid && length == 1 && command == "." && armed;
    wire transaction = newline && !invalid && length >= 3 && length[0] && command == "W" && armed;
    wire expired = armed && watchdog == 27'(TIMEOUT_CLOCKS - 1);

    always_ff @(posedge clk) begin
        if (reset) begin
            length <= 0; invalid <= 0; command <= 0; high_nibble <= 0;
            pending <= 0; read_index <= 0; mute_pending <= 1;
            watchdog <= 0; armed <= 0; bus_data <= 0;
            reply <= 0; reply_left <= 0; tx_wait <= 0;
        end else begin
            if (transmit_valid) begin
                reply <= {8'd0, reply[39:8]};
                reply_left <= reply_left - 1'b1;
                tx_wait <= 1;
            end
            if (transmit_busy) tx_wait <= 0;
            if (armed) watchdog <= watchdog + 1'b1;
            if (bus_slot) begin
                bus_data <= 0;
                if (mute_pending) begin
                    bus_data <= 8'hd0;
                    mute_pending <= 0;
                end else if (pending != 0) begin
                    bus_data <= words[read_index];
                    read_index <= read_index + 1'b1;
                    pending <= pending - 1'b1;
                end
            end
            if (receive_valid && received != 13 && received != 10) begin
                if (length == 0) command <= received;
                else if (command == "W") begin
                    if (!(digit || lower || upper)) invalid <= 1;
                    if (length[0]) high_nibble <= hex_value[3:0];
                    else if (length <= 16) begin
                        words[(length - 2) >> 1] <= word_value;
                        if (!legal_word) invalid <= 1;
                    end
                end
                if (length == 17 || pending != 0) invalid <= 1;
                else length <= length + 1'b1;
            end
            if (newline) begin
                length <= 0; invalid <= 0;
                if (handshake) begin
                    armed <= 1; watchdog <= 0; mute_pending <= 1; pending <= 0;
                    reply <= {8'd10, "1", "U", "P", "A"}; reply_left <= 5;
                end else if (heartbeat) watchdog <= 0;
                else if (transaction) begin
                    watchdog <= 0; pending <= 4'(length >> 1); read_index <= 0;
                end
            end
            if (expired || receive_error || (newline && !(handshake || heartbeat || transaction))) begin
                armed <= 0; pending <= 0; mute_pending <= 1;
                length <= 0; invalid <= 0;
                reply <= {8'd0, 8'd10, "R", "R", "E"}; reply_left <= 4;
            end
        end
    end
endmodule
`default_nettype wire
