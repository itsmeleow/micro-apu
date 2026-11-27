# MicroAPU

MicroAPU is a two-voice chiptune synthesizer for the Tiny Tapeout SKY26e micro tile. A host sets each note's pitch and enables the voices; the ASIC generates the sound autonomously.

- Two independently programmable square-wave voices with simultaneous playback.
- Mono PWM audio on output 7, compatible with the Tiny Tapeout Audio PMOD.
- 2 MHz input clock and 500 kHz PWM carrier.
- Browser piano, MIDI-file player and two-part step sequencer.
- Basys 3 FPGA implementation and a Tiny Tapeout DBv3 USB bridge.

## MicroAPU Studio
**[Open MicroAPU Studio](https://itsmeleow.github.io/micro-apu/)** · [Chip layout](https://gds-viewer.tinytapeout.com/?pdk=sky130A&model=https%3A%2F%2Fitsmeleow.github.io%2Fmicro-apu%2Flayout%2Ftinytapeout.oas)

Start the local application with Python 3:

```sh
make studio
```

Open http://127.0.0.1:8000/ and enable **Browser audio** to play without a board. Use the mouse, touch, or A/S/D/F/G/H/J/K keys; W/E/T/Y/U play the accidentals. When a third note is played, it replaces the oldest active voice.

The **Step sequencer** plays a repeating eight-step pattern with two note parts, rests and adjustable tempo. **MIDI player** lets you select the included Super Mario 64 medley or open a standard MIDI file of type 0 or 1, then select **Play MIDI**. It follows note events and tempo changes within the two-voice limit; percussion, instruments, expression and controllers are not supported.

Select **Connect board** to send notes over USB to a Basys 3 or Tiny Tapeout controller. Board connections require a WebSerial-compatible Chromium browser on localhost or HTTPS. Browser audio also works without WebSerial and previews the chip's quantized pitches locally. MIDI and sequencer playback continue when the window loses focus. Held piano keys are released to prevent stuck notes; **Stop** or **All notes off** ends playback.



## Documentation

| Guide | Contents |
|---|---|
| [ASIC datasheet](docs/info.md) | Pins, registers, timing, pitch conversion and note examples |
| [Basys 3](fpga/README.md) | Vivado build, programming, USB and Audio PMOD wiring |
| [Tiny Tapeout bridge](firmware/README.md) | RP2350 installation and serial protocol |
| [Tests](test/README.md) | RTL, host software and gate-level verification |

## Architecture

```mermaid
flowchart LR
  Note["Musical note (A4)"] --> Host["Host software<br/>Note → seed"]
  Host --> Bridge["Board bridge<br/>Register writes"]

  subgraph ASIC["MicroAPU ASIC"]
    Decode["Command decoder"] --> Registers["Pitch seeds<br/>Voice enables"]
    Registers --> CH1["CH1<br/>LFSR oscillator"]
    Registers --> CH2["CH2<br/>LFSR oscillator"]
    CH1 --> Mixer["Audio mixer<br/>Frame latch"]
    CH2 --> Mixer
    Mixer --> PWM["PWM<br/>500 kHz"]
  end

  Bridge --> Decode
  PWM -->|"uo_out[7]"| Filter
  subgraph PMOD["Audio PMOD"]
    Filter["Low-pass filter"] --> Output["Headphones or piezo"]
  end
  Output --> Sound["Audible sound"]
```

The host converts each note to a seven-bit oscillator seed and writes it to the chip. Two LFSR timers share a divide-by-128 tone enable and generate independent 50% duty square waves. The mixer captures their combined level once per four-clock PWM frame: zero, one or two high voices produce 0%, 50% or 100% duty.

At 2 MHz, the selectable frequency range is 61.516–7812.5 Hz. Integer timing limits tuning accuracy, especially at higher notes: A4 produces 434.028 Hz, or −23.659 cents. The [datasheet](docs/info.md#frequency-conversion) describes the conversion and supported range. The design has fixed voice levels and duty cycles; noise, envelopes and frequency sweep are not supported.

## Development and verification

Install Python 3, Icarus Verilog, Verilator and Node.js. The local regression used Icarus 12, Verilator 5.020 and Node 24. From the repository root:

```sh
python3 -m venv .venv
.venv/bin/pip install -r test/requirements.txt
make check
```

`make check` runs RTL lint, standalone SystemVerilog checks, cocotb, Python and JavaScript tests, and the RTL audio demonstration.

| Command | Result |
|---|---|
| `make rtl` | Cycle-by-cycle comparison against the Python reference model |
| `make sv` | Standalone self-checking simulation; writes `build/voices.vcd` |
| `make waves` | Opens the waveform in GTKWave |
| `make host` | Python and JavaScript tests |
| `make audio` | Renders RTL PWM to `build/micro-apu.wav` and checks 16 note frequencies |
| `make gates` | Gate-level regression using the local hardened netlist and SKY130 models |
| `bash fpga/test.sh` | Basys 3 UART and controller simulation |
| `bash fpga/build.sh` | Basys 3 bitstream build with Vivado and Artix-7 support |

The audio demo is an original eight-step melody with harmony. Its 1.232-second WAV averages 64 RTL clock samples per PCM sample and removes DC, producing 31,250 samples/s.

Local physical verification passed DRC, LVS, antenna checks, nine-corner timing and 17 Tiny Tapeout prechecks. Measured area and timing are documented in the [datasheet](docs/info.md#physical-verification). These results cover local verification; physical board and silicon operation have not been validated.

## License

MicroAPU is licensed under [Apache-2.0](LICENSE). Dependencies retain their respective upstream licenses. The included Super Mario 64 MIDI is a third-party arrangement and is not covered by the project’s code license.
