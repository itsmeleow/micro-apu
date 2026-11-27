"""Compile the original two-part score, then verify and decimate RTL pin samples."""
import argparse
import array
import json
from pathlib import Path
import sys
import wave

from model import CLOCK_HZ, SEEDS, frequency, note_period

SCORE = json.loads(Path("web/demo.json").read_text())
STEP = 300_000
DECIMATION = 64


def compile_score():
    with Path("build/score.txt").open("w") as output:
        for chord in SCORE:
            commands = [0xD0]
            for voice, note in enumerate(chord):
                seed = SEEDS[note_period(note)]
                commands.extend([0x80 + voice * 32 + (seed & 15),
                                 0x90 + voice * 32 + (seed >> 4)])
            commands.append(0xD3)
            for bus in commands:
                print(f"{bus:02x} 1", file=output)
            print(f"00 {STEP - len(commands)}", file=output)
        print("d0 1", file=output)
        print("00 63999", file=output)


def render():
    pins = Path("build/pins.bin").read_bytes()
    assert len(pins) == len(SCORE) * STEP + 64_000
    assert all(value == 0 for value in pins[-63_990:])
    for step, chord in enumerate(SCORE):
        samples = pins[step * STEP + 128:(step + 1) * STEP]
        for voice, note in enumerate(chord):
            mask = 1 << voice
            rising = [i for i in range(1, len(samples))
                      if samples[i] & mask and not samples[i - 1] & mask]
            assert len(rising) > 4
            measured = CLOCK_HZ * (len(rising) - 1) / (rising[-1] - rising[0])
            assert abs(measured - frequency(note_period(note))) < 0.001
            print(f"step {step+1}, voice {voice+1}, MIDI {note}: {measured:.3f} Hz")

    # Average 16 full PWM frames per PCM sample. Remove DC with a one-pole
    # high-pass (about 20 Hz), as on an AC-coupled headphone output.
    audio = array.array("h")
    dc = 0.0
    for start in range(0, len(pins), DECIMATION):
        window = pins[start:start + DECIMATION]
        average = sum(value >> 7 for value in window) / len(window)
        dc += 0.004 * (average - dc)
        audio.append(round(30000 * (average - dc)))
    if sys.byteorder != "little":
        audio.byteswap()
    with wave.open("build/micro-apu.wav", "wb") as output:
        output.setparams((1, 2, CLOCK_HZ // DECIMATION, 0, "NONE", "PCM"))
        output.writeframes(audio.tobytes())
    with wave.open("build/micro-apu.wav") as check:
        assert check.getnframes() * DECIMATION == len(pins)
        print(f"{check.getnframes()} samples, {check.getframerate()} Hz, "
              f"{check.getnframes() / check.getframerate():.3f} seconds")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("score", "wav"))
    if parser.parse_args().operation == "score":
        compile_score()
    else:
        render()
