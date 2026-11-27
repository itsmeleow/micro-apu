"""MicroAPU USB CDC bridge for the TT DBv3 RP2350 firmware."""
import sys
import select
import time

from machine import Pin
from rp2 import PIO, StateMachine, asm_pio
from ttboard.demoboard import DemoBoard
from ttboard.mode import RPMode
from ttboard.boot.demoboard_detect import DemoboardDetect, DemoboardVersion
from ttboard.util import platform
from ttboard.pins.gpio_map import GPIOMap

from protocol import Session


@asm_pio(out_init=(PIO.OUT_LOW,) * 8, sideset_init=PIO.OUT_LOW,
         out_shiftdir=PIO.SHIFT_RIGHT)
def project_bus():
    # An empty FIFO copies X (zero) into OSR. Idle cycles clear the strobe.
    wrap_target()
    pull(noblock).side(0)
    out(pins, 8).side(0)
    nop().side(1)
    nop().side(1)
    wrap()


def run():
    tt = DemoBoard.get()
    inputs = [getattr(GPIOMap, "UI_IN" + str(i)) for i in range(8)]
    if (not platform.IsRP2350 or DemoboardDetect.PCB != DemoboardVersion.TTDBv3 or
            GPIOMap.RP_PROJCLK != 16 or inputs != list(range(17, 25))):
        raise RuntimeError("Expected the production DBv3 pin map")
    tt.mode = RPMode.ASIC_RP_CONTROL
    if not tt.shuttle.tt_um_leowang_micro_apu.enable():
        raise RuntimeError("MicroAPU selection failed")
    manual = getattr(tt, "manual_project_clock", None)
    if manual is not None:
        manual.monitoring = False
    tt.clock_project_stop()
    tt.reset_project(True)
    tt.pins.project_clk_driven_by_RP2(True)
    sm = StateMachine(0, project_bus, freq=8_000_000,
                      sideset_base=Pin(16), out_base=Pin(17))
    sm.exec("set(x, 0)")
    sm.active(1)
    try:
        time.sleep_ms(1)
        tt.reset_project(False)
        poll = select.poll()
        poll.register(sys.stdin, select.POLLIN)
        session = Session(sm.put, print, time.ticks_diff)
        while True:
            session.poll(time.ticks_ms())
            if poll.poll(5):
                session.receive(sys.stdin.read(1), time.ticks_ms())
    finally:
        sm.put(0xd0)
        time.sleep_ms(1)
        tt.reset_project(True)
        time.sleep_ms(1)
        sm.active(0)
        tt.pins.project_clk_driven_by_RP2(False)
        for gpio in inputs:
            Pin(gpio, Pin.IN)
