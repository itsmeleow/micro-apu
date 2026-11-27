# SPDX-License-Identifier: Apache-2.0
import random

import cocotb
from cocotb.triggers import Timer

from model import CLOCK_HZ, SEEDS, TICK_CLOCKS, Model, frequency, note_period


class Bench:
    """Drive on the falling edge and sample after propagation."""
    def __init__(self, dut):
        self.dut = dut
        self.model = Model()
        self.cycle = 0

    async def step(self, bus=0, reset=False):
        self.dut.clk.value = 0
        self.dut.rst_n.value = int(not reset)
        self.dut.ui_in.value = bus
        await Timer(250, unit="ns")
        self.dut.clk.value = 1
        await Timer(250, unit="ns")
        self.cycle += 1
        pins = self.dut.uo_out.value
        assert pins.is_resolvable, f"unknown output at clock {self.cycle}: {pins}"
        expected = self.model.step(bus, reset)
        assert int(pins) == expected, (self.cycle, hex(bus), reset, hex(int(pins)), hex(expected))
        return int(pins)

    async def program(self, voice, period):
        seed = SEEDS[period]
        await self.step(0x80 | (voice << 5) | (seed & 15))
        await self.step(0x90 | (voice << 5) | (seed >> 4))


@cocotb.test()
async def register_writes_and_reset(dut):
    bench = Bench(dut)
    await bench.step(reset=True)
    for command in (0x92, 0x85, 0x85, 0xA1, 0xB0, 0xC7, 0xEF, 0xFF, 0x53, 0xD3):
        await bench.step(command)
    for _ in range(5000):
        await bench.step()
    assert await bench.step(0xDF, reset=True) == 0
    for _ in range(128):
        assert await bench.step() == 0


@cocotb.test()
async def period_limits_and_independent_voices(dut):
    bench = Bench(dut)
    for voice in range(2):
        for period in (0, 1, 63, 126):
            await bench.step(reset=True)
            await bench.program(voice, period)
            await bench.step(0xD0 | 1 << voice)
            half = TICK_CLOCKS * (1 + period)
            edges = []
            previous = 0
            for clock in range(3 * half):
                wave = (await bench.step() >> voice) & 1
                if wave != previous:
                    edges.append(clock)
                previous = wave
            assert len(edges) == 3
            assert edges[1] - edges[0] == edges[2] - edges[1] == half


@cocotb.test()
async def pwm_frames_and_mutes(dut):
    bench = Bench(dut)
    await bench.step(reset=True)
    await bench.program(0, 0)
    await bench.program(1, 1)
    await bench.step(0xD3)
    seen = set()
    for mask in (3, 1, 2, 0, 3):
        await bench.step(0xD0 | mask)
        for _ in range(320):
            before = bench.model.waves()
            pins = await bench.step()
            if bench.model.clock % 4 == 0:
                seen.add(before)
                frame = [pins >> 7]
                for _ in range(3):
                    frame.append(await bench.step() >> 7)
                high = before.bit_count() * 2
                assert frame == [1] * high + [0] * (4 - high)
    assert seen == {0, 1, 2, 3}


@cocotb.test()
async def randomized_commands(dut):
    bench = Bench(dut)
    rng = random.Random(0xA9_02)
    await bench.step(reset=True)
    for _ in range(80):
        for _ in range(rng.randrange(2, 7)):
            await bench.step(rng.randrange(256))
        for _ in range(rng.randrange(20, 700)):
            await bench.step()
    await bench.step(reset=True)


@cocotb.test()
async def retune_while_other_voice_runs(dut):
    bench = Bench(dut)
    await bench.step(reset=True)
    await bench.program(0, 3)
    await bench.program(1, 2)
    await bench.step(0xD3)
    rising = []
    previous = 0
    changes = {1301: 0xD2, 1302: 0x85, 1303: 0x96, 1304: 0xD3,
               2811: 0xD2, 2812: 0xD3}
    for clock in range(5200):
        pins = await bench.step(changes.get(clock, 0))
        if (pins & ~previous) & 2:
            rising.append(clock)
        previous = pins
    assert len(rising) >= 6
    assert set(b - a for a, b in zip(rising, rising[1:])) == {2 * 3 * TICK_CLOCKS}


@cocotb.test()
async def two_note_score(dut):
    bench = Bench(dut)
    await bench.step(reset=True)
    for chord in ((69, 76), (72, 79)):
        await bench.step(0xD0)
        for voice, note in enumerate(chord):
            await bench.program(voice, note_period(note))
        await bench.step(0xD3)
        edges = [[], []]
        previous = 0
        for clock in range(16_000):
            pins = await bench.step()
            for voice in range(2):
                if (pins & ~previous) & (1 << voice):
                    edges[voice].append(clock)
            previous = pins
        for note, rising in zip(chord, edges):
            assert len(rising) >= 3
            measured = CLOCK_HZ / (rising[-1] - rising[0]) * (len(rising) - 1)
            assert abs(measured - frequency(note_period(note))) < 0.001
