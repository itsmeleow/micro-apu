"""Play two MIDI notes through an already-running MicroAPU board bridge."""
import argparse
import time

import serial

from model import SEEDS, note_period


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port")
    parser.add_argument("notes", nargs="+", type=int)
    parser.add_argument("--seconds", type=float, default=1.0)
    args = parser.parse_args()
    if len(args.notes) > 2 or not all(0 <= n <= 127 for n in args.notes) or not 0 < args.seconds <= 60:
        parser.error("Use one or two MIDI notes (0–127) and a duration up to 60 seconds")
    with serial.Serial(args.port, 115200, timeout=0.2, write_timeout=1) as board:
        board.write(b"?\n")
        deadline = time.monotonic() + 2
        while board.readline().strip() != b"APU1":
            if time.monotonic() > deadline:
                raise SystemExit("MicroAPU bridge did not identify itself")
        try:
            words = [0xd0]
            for voice, note in enumerate(args.notes):
                seed = SEEDS[note_period(note)]
                base = 0x80 + 32 * voice
                words.extend([base | (seed & 15), (base + 16) | (seed >> 4)])
            words.append(0xd0 | ((1 << len(args.notes)) - 1))
            board.write(("W" + bytes(words).hex() + "\n").encode())
            end = time.monotonic() + args.seconds
            while time.monotonic() < end:
                board.write(b".\n")
                time.sleep(min(0.2, max(0, end - time.monotonic())))
        finally:
            board.write(b"Wd0\n")
            board.flush()


if __name__ == "__main__":
    main()
