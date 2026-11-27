# Basys 3 implementation

The FPGA target is the Digilent Basys 3, with an XC7A35T-1CPG236C Artix-7. The adapter wraps the same verified ASIC modules with a 100 MHz to 2 MHz clock divider, UART and command parser. It accepts Studio's existing protocol through the board's onboard USB-UART bridge at 115200 baud, 8N1. It needs no RP2040/RP2350 controller.

## Build and program

Install AMD Vivado with Artix-7 support and put vivado on PATH. From the repository root run these commands.

```sh
bash fpga/test.sh
bash fpga/build.sh
```

The bitstream is build/basys3/micro_apu.bit. Timing, utilization and DRC reports are in that directory. The build fails on negative setup or hold slack and Vivado checks pin assignments before emitting the bitstream. FPGA-only generated copies make input net types explicit for Vivado. The ASIC source files remain the source of truth.

To load the image, connect the Basys 3 PROG USB port, power the board, open Vivado Hardware Manager, select Open Target → Auto Connect, then Program Device and select micro_apu.bit. This loads volatile FPGA configuration. Reprogram after power cycling. Close serial terminals before connecting Studio.

In Studio select Connect board and the Basys 3 serial port, then play the keyboard or load a MIDI file. The browser audio preview can be turned off to hear only the board output. The Python fallback also works with software/play.py PORT 69 76. Center button resets the design. LED0 and LED1 show voice waveforms, and LED2 shows an armed serial session.

## Audio wiring

Attach the Tiny Tapeout Audio PMOD to JA with its signal-7 input on JA10. The FPGA maps JA[7] to package pin G3. JA5/JA11 are ground and JA6/JA12 supply 3.3 V. Verify the connector orientation and the Audio PMOD's output-7 selection before powering it. JA1 and JA2 expose the voice waveforms. JA3, JA4, JA7, JA8 and JA9 are driven low. Use the PMOD's filtered audio output. A bare speaker must not be connected directly to FPGA GPIO.

| Basys 3 connection | FPGA package pin | Purpose |
|---|---|---|
| Oscillator | W5 | 100 MHz input |
| Center button | U18 | Reset, active high |
| USB UART RX / TX | B18 / A18 | Host control and handshake |
| JA10 | G3 | 500 kHz mono PWM |
| JA1 / JA2 | J1 / L2 | Voice 1 / voice 2 |
| LED0 / LED1 / LED2 | U16 / E19 / U19 | Waveforms / session |

Pin assignments follow the [Digilent master constraints](https://github.com/Digilent/digilent-xdc/blob/master/Basys-3-Master.xdc).

## Command handling and clocking

Send ? and newline to arm and receive APU1. W followed by 1–8 hexadecimal register bytes and newline commits a transaction. A dot and newline is a heartbeat. CR is ignored. The parser validates the complete line before applying writes. Malformed lines or UART framing errors mute and disarm with ERR. A 750 ms watchdog also mutes and disarms. Studio sends a heartbeat every 200 ms. A fresh handshake is required after a timeout.

The UART uses 868 board clocks per bit, approximately 115207 baud. Both asynchronous inputs have two-stage synchronizers. Register writes are released at the falling edge of the 2 MHz clock, providing about 250 ns before the next ASIC sampling edge. The generated clock uses a global clock buffer and is constrained relative to the 100 MHz input. Audio timing and seed conversion match the ASIC.

## Verification and CI

The self-checking simulation sends real UART frames through the top-level pins and checks the handshake response, chord registers, malformed-frame rejection, session rearming, watchdog and center-button reset. Vivado builds the actual device bitstream locally. Physical Basys 3 sound and USB operation remain untested.

The fpga workflow runs simulation on GitHub-hosted runners. Full bitstream builds require Vivado. A manual workflow input enables the build on a self-hosted runner labelled vivado with Vivado on PATH. Without that runner, use the local build command. The previous FabricFox image is superseded by this target.
