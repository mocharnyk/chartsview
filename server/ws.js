// Одне з'єднання на адресу: підписки з лічильником, перепідключення, пінг.
export class Hub {
  constructor({ url, sub, unsub, parse, ping }) {
    Object.assign(this, { url, sub, unsub, parse, ping });
    this.topics = new Map(); // topic -> Set<listener>
    this.retry = 0;
  }
  add(topic, listener) {
    let set = this.topics.get(topic);
    if (!set) {
      this.topics.set(topic, set = new Set());
      this.#send(this.sub(topic));
    }
    set.add(listener);
    this.#open();
    return () => {
      if (!set.delete(listener) || set.size) return;
      this.topics.delete(topic);
      this.#send(this.unsub(topic));
      if (!this.topics.size) { clearTimeout(this.timer); this.timer = null; this.ws?.close(); }
    };
  }
  #send(m) {
    if (this.ws?.readyState === 1) this.ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  }
  #open() {
    if (this.ws || this.timer) return;
    const ws = this.ws = new WebSocket(this.url);
    let last = Date.now(), done = false;
    const beat = setInterval(() => {
      if (Date.now() - last > 120000) return end();
      if (this.ping) this.#send(this.ping);
    }, 20000);
    const end = () => {
      if (done) return;
      done = true;
      clearInterval(beat);
      try { ws.close(); } catch {}
      this.ws = null;
      if (this.topics.size) this.timer = setTimeout(() => { this.timer = null; this.#open(); }, Math.min(30000, 1000 * 2 ** this.retry++));
    };
    ws.onopen = () => {
      for (const [t, set] of this.topics) {
        ws.send(JSON.stringify(this.sub(t)));
        if (this.opened) for (const l of set) l(null); // null = був розрив, треба дозавантажити пропущене
      }
      this.opened = true;
      this.retry = 0;
    };
    ws.onmessage = e => {
      last = Date.now();
      if (e.data === 'pong') return;
      let m;
      try { m = this.parse(JSON.parse(e.data)); } catch { return; }
      if (m) for (const l of this.topics.get(m.topic) || []) l(m.bar);
    };
    ws.onerror = end;
    ws.onclose = end;
  }
}
