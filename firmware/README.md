# Board bridge

The target chosen is the production Tiny Tapeout DBv3 RP2350B. The owner's exact board is unconfirmed. Source API inspection used tt-micropython-firmware revision 15ba5ced7aae7746ea2f9004cb412109c9fe9c83. Physical validation is pending.

The bridge requires its firmware and project index to include MicroAPU. Copy bridge.py and protocol.py to the board after reviewing its installed firmware and preserving personal files. Run import bridge; bridge.run() from the board REPL, close that terminal, then use Studio Connect board. PIO state machine 0 must be free. The script checks the production pin map, disables manual clock monitoring and owns clock GPIO16 and inputs GPIO17–24. Reset is GPIO14 through the official board API. Project selection also sets the micro-tile subaddress.

Four PIO instructions at 8 MHz create the 2 MHz project clock. Empty FIFO cycles write zero. Register data is established 125 ns before the rising edge. Host traffic cannot stop the PIO clock. A session watchdog mutes after 750 ms without a complete valid frame. Browser heartbeats arrive every 200 ms.

USB CDC uses 115200 baud settings. Send ? followed by newline to arm the session and receive APU1. Send W followed by 1–8 hexadecimal bus bytes and newline. Send a dot and newline as heartbeat. Invalid frames return ERR, mute and require another handshake. Wd0 followed by newline mutes. Shared examples are in web/chip.json. Stop and disconnect send mute. A broken connection relies on the watchdog.

Use the output PMOD header and Audio PMOD output-7 selection. Verify the board revision, connector orientation and 3.3 V supply before wiring. Use the filtered/amplified PMOD output for headphones or a speaker. The official DBv3 guide specifies 3.3 V GPIO.

Sources are the [board firmware](https://github.com/TinyTapeout/tt-micropython-firmware), [DBv3 guide](https://www.tinytapeout.com/guides/get-started-demoboard-etr/) and [Audio PMOD](https://github.com/MichaelBell/tt-audio-pmod). No device was flashed during development.
