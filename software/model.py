"""Cycle model of MicroAPU. A step samples the pins on one rising edge."""
from math import floor, log2
import json
from pathlib import Path

SPEC = json.loads((Path(__file__).resolve().parents[1] / "web/chip.json").read_text())
CLOCK_HZ = SPEC["clockHz"]
TICK_CLOCKS = CLOCK_HZ // SPEC["tickHz"]
SEEDS = SPEC["seeds"]  # index is the number of ticks minus one


def frequency(period):
    return CLOCK_HZ / (2 * TICK_CLOCKS * (period + 1))


def note_period(note):
    target = 440 * 2 ** ((note - 69) / 12)
    ticks = floor(frequency(0) / target + 0.5)
    return min(len(SEEDS), max(1, ticks)) - 1


def cents(note):
    return 1200 * log2(frequency(note_period(note)) / (440 * 2 ** ((note - 69) / 12)))


class Model:
    def __init__(self):
        self.clock = 0
        self.seed = [0, 0]
        self.next_edge = [None, None]
        self.phase = [0, 0]
        self.mask = 0
        self.sample = 0

    def waves(self):
        return (self.phase[0] | self.phase[1] << 1) & self.mask

    def step(self, bus=0, reset=False):
        if reset:
            self.__init__()
            return 0

        self.clock += 1
        if self.clock % 4 == 0:
            self.sample = self.waves().bit_count()
        for voice in range(2):
            if not self.mask & (1 << voice):
                self.phase[voice] = 0
                self.next_edge[voice] = None
            elif self.clock % TICK_CLOCKS == 0:
                if self.next_edge[voice] in (None, self.clock):
                    self.phase[voice] ^= 1
                    seed = self.seed[voice]
                    half_ticks = SEEDS.index(seed) + 1 if seed else 1
                    self.next_edge[voice] = self.clock + TICK_CLOCKS * half_ticks

        address, data = (bus >> 4) & 7, bus & 15
        if bus & 128:
            if address < 4:
                voice, nibble = divmod(address, 2)
                shift = 4 * nibble
                self.seed[voice] &= ~(15 << shift)
                self.seed[voice] |= (data << shift) & 127
            elif address == 5:
                self.mask = data & 3

        pwm = self.clock % 4 < 2 * self.sample
        return self.waves() | (int(pwm) << 7)


if __name__ == "__main__":
    print("MIDI period frequency_Hz error_cents")
    for note in range(35, 120):
        print(f"{note:3} {note_period(note):3} {frequency(note_period(note)):9.3f} {cents(note):+8.2f}")
