import sys
import unittest
from pathlib import Path

from model import CLOCK_HZ, Model, SEEDS, SPEC, TICK_CLOCKS, cents, frequency, note_period

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "firmware"))
from protocol import Session, decode


class TuningTests(unittest.TestCase):
    def test_every_seed_reaches_terminal_at_the_specified_tick(self):
        self.assertEqual(set(SEEDS), set(range(1, 128)))
        for ticks, state in enumerate(SEEDS, start=1):
            # Move forward in the polynomial cycle. The table lists starts
            # in reverse order, so the first visit to 1 must be tick N.
            for _ in range(ticks - 1):
                self.assertNotEqual(state, 1)
                feedback = ((state >> 6) ^ (state >> 5)) & 1
                state = ((state << 1) & 127) | feedback
            self.assertEqual(state, 1)

    def test_tuning_clamps_and_rounds(self):
        self.assertEqual(note_period(0), 126)
        self.assertEqual(note_period(127), 0)
        self.assertEqual(note_period(69), 17)
        self.assertAlmostEqual(frequency(17), 434.0277778)
        self.assertAlmostEqual(cents(69), -23.6593747714)

    def test_bus_vectors_decode_and_play(self):
        for vector in SPEC["examples"]:
            model = Model()
            words = decode(vector["packet"].strip())
            for word in words:
                model.step(word)
            self.assertEqual(model.mask, (1 << len(vector["notes"])) - 1)
            for i, note in enumerate(vector["notes"]):
                self.assertEqual(model.seed[i], SEEDS[note_period(note)])

    def test_pwm_frame_and_reset(self):
        model = Model()
        model.step(0xd1)
        for _ in range(TICK_CLOCKS):
            model.step()
        self.assertEqual(model.waves(), 1)
        self.assertEqual(model.step(reset=True), 0)
        self.assertEqual(CLOCK_HZ // 4, 500_000)


class ProtocolTests(unittest.TestCase):
    def test_watchdog_requires_fresh_handshake(self):
        words, replies = [], []
        session = Session(words.append, replies.append, lambda now, last: now - last)
        for char in "?\r\nWd1\n":
            session.receive(char, 100)
        self.assertEqual((words, replies), ([0xd0, 0xd1], ["APU1"]))
        session.poll(849)
        self.assertTrue(session.armed)
        session.poll(850)
        self.assertFalse(session.armed)
        for char in "Wd3\n?\nW" + "80" * 9 + "\n":
            session.receive(char, 900)
        self.assertEqual(words, [0xd0, 0xd1, 0xd0, 0xd0, 0xd0, 0xd0])
        self.assertEqual(replies, ["APU1", "ERR", "APU1", "ERR"])

    def test_whole_frame_validation(self):
        for line in ("", "W", "Wd", "W d0", "Wff", "W80d4", "W80+c", "W" + "80" * 9):
            with self.subTest(line=line), self.assertRaises(ValueError):
                decode(line)
        self.assertEqual(decode("Wd0809FA0B0D3"), [0xd0, 0x80, 0x9f, 0xa0, 0xb0, 0xd3])


if __name__ == "__main__":
    unittest.main()
