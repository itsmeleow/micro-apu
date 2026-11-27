"""Validate the entire line before clocking any register write."""
def decode(line):
    if not line.startswith("W") or not 3 <= len(line) <= 17 or len(line) % 2 != 1:
        raise ValueError("Invalid frame length or command")
    if any(char not in "0123456789abcdefABCDEF" for char in line[1:]):
        raise ValueError("Expected hex data")
    words = [int(line[i:i+2], 16) for i in range(1, len(line), 2)]
    if not all(0x80 <= word <= 0xbf or 0xd0 <= word <= 0xd3 for word in words):
        raise ValueError("Unknown register")
    return words


class Session:
    """A complete handshake arms writes until the watchdog expires."""
    def __init__(self, put, reply, ticks_diff):
        self.put = put
        self.reply = reply
        self.ticks_diff = ticks_diff
        self.armed = False
        self.last = 0
        self.line = ""
        self.discard = False

    def disarm(self):
        self.put(0xd0)
        self.armed = False

    def poll(self, now):
        if self.armed and self.ticks_diff(now, self.last) >= 750:
            self.disarm()
            self.line = ""
            self.discard = False

    def receive(self, char, now):
        if not char or char == "\r":
            return
        if char != "\n":
            if len(self.line) < 17:
                self.line += char
            else:
                self.discard = True
            return
        try:
            if self.discard:
                raise ValueError("Frame too long")
            if self.line == "?":
                self.put(0xd0)
                self.armed = True
                self.reply("APU1")
            elif not self.armed:
                raise ValueError("Handshake required")
            elif self.line != ".":
                for word in decode(self.line):
                    self.put(word)
            self.last = now
        except ValueError:
            self.disarm()
            self.reply("ERR")
        self.line = ""
        self.discard = False
