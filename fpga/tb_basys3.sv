`timescale 1ns/1ps
module BUFG(input wire I, output wire O);
    assign O = I;
endmodule
module tb_basys3;
    reg clk=0, btnC=1, RsRx=1;
    wire RsTx;
    wire [7:0] JA;
    wire [2:0] led;
    basys3_top dut(.*);
    defparam dut.bridge.TIMEOUT_CLOCKS = 500000;
    always #5 clk=~clk;
    task automatic send_byte(input reg [7:0] value);
        @(negedge clk); RsRx=0;
        repeat(868) @(negedge clk);
        for(integer bit_index=0;bit_index<8;bit_index++) begin
            RsRx=value[bit_index]; repeat(868) @(negedge clk);
        end
        RsRx=1;repeat(868) @(negedge clk);
    endtask
    task automatic send_line(input string line);
        for(integer i=0;i<line.len();i++) send_byte(line[i]);
    endtask
    string response="";
    reg [7:0] character;
    initial forever begin
        @(negedge RsTx);
        repeat(1302) @(posedge clk);
        for(integer i=0;i<8;i++) begin
            character[i]=RsTx;
            repeat(868) @(posedge clk);
        end
        if (!RsTx) $fatal(1,"Bad UART stop bit");
        response={response,character};
    end
    initial begin
        repeat(300) @(negedge clk);btnC=0;
        repeat(200) @(negedge clk);
        send_byte("?");send_byte(13);send_byte(10);
        repeat(50000) @(negedge clk);
        if(response!="APU1\n") $fatal(1,"Handshake response %s",response);
        send_line("Wd08596a7b5d3\n");
        repeat(2000) @(negedge clk);
        if(dut.apu.enabled!=3 || dut.apu.voices[0].voice.seed!=101 || dut.apu.voices[1].voice.seed!=87)
            $fatal(1,"Chord did not reach ASIC registers");
        send_line("Wd0ff\n");
        repeat(2000) @(negedge clk);
        if(dut.apu.enabled!=0 || led[2]) $fatal(1,"Invalid frame did not disarm");
        send_line("Wd3\n");
        if(dut.apu.enabled!=0) $fatal(1,"Unarmed write accepted");
        send_line("?\n");send_line("Wd3\n");
        repeat(2000) @(negedge clk);
        if(dut.apu.enabled!=3) $fatal(1,"Rearming failed");
        repeat(500100) @(negedge clk);
        if(dut.apu.enabled!=0 || led[2]) $fatal(1,"Watchdog failed");
        send_line("?\n");
        send_line("W8081828384858687\n");
        repeat(2000) @(negedge clk);
        if(dut.apu.voices[0].voice.seed[3:0]!=7) $fatal(1,"Eight-byte frame failed");
        send_line("Wd18080808080808080\n");
        repeat(2000) @(negedge clk);
        if(dut.apu.enabled!=0 || led[2]) $fatal(1,"Oversized frame accepted");
        btnC=1;repeat(200) @(negedge clk);
        if(JA!=0) $fatal(1,"Button reset failed");
        $display("PASS Basys3 UART handshake, chord, atomic rejection, rearm, watchdog, reset");$finish;
    end
    initial #15000000 $fatal(1,"Timeout");
endmodule
