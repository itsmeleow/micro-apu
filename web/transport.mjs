export class MockTransport {
  constructor() { this.last = ""; }
  send(line) { this.last = line.trim(); }
}

export class SerialTransport {
  constructor(port, lost) {
    this.port = port;
    this.lost = lost;
    this.queue = Promise.resolve();
    this.pending = 0;
  }

  async open() {
    await this.port.open({baudRate: 115200});
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    const identified = new Promise((resolve, reject) => {
      this.identify = resolve;
      this.rejectOpen = reject;
    });
    this.reading = this.read();
    const timeout = setTimeout(() => this.rejectOpen(Error("MicroAPU bridge did not answer")), 2000);
    try {
      this.send("?\n");
      await identified;
    } finally {
      clearTimeout(timeout);
    }
    this.heartbeat = setInterval(() => this.send(".\n"), 200);
  }

  async read() {
    let line = "";
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const {value, done} = await this.reader.read();
        if (done) break;
        for (const char of decoder.decode(value, {stream: true})) {
          if (char === "\n") {
            if (line.trim() === "APU1") this.identify();
            if (line.trim() === "ERR") throw Error("Bridge rejected the session");
            line = "";
          } else line = (line + char).slice(-100);
        }
      }
      if (!this.closing) throw Error("Board disconnected");
    } catch (error) {
      this.fail(error);
    } finally {
      this.reader.releaseLock();
    }
  }

  fail(error) {
    if (this.closing || this.failed) return;
    this.failed = true;
    clearInterval(this.heartbeat);
    this.rejectOpen?.(error);
    this.lost(error);
  }

  send(line) {
    if (this.closing || this.failed) return;
    if (this.pending >= 32) return this.fail(Error("Board writes are falling behind"));
    this.pending++;
    this.queue = this.queue.then(async () => {
      if (!this.failed && !this.closing) await this.writer.write(new TextEncoder().encode(line));
    }).catch(error => this.fail(error)).finally(() => this.pending--);
  }

  async close() {
    if (this.closing) return;
    this.closing = true;
    clearInterval(this.heartbeat);
    try {
      await this.queue;
      if (this.writer && !this.failed) await this.writer.write(new TextEncoder().encode("Wd0\n"));
    } finally {
      await this.reader?.cancel().catch(() => {});
      await this.reading;
      this.writer?.releaseLock();
      if (this.port.readable || this.port.writable) await this.port.close();
    }
  }
}
