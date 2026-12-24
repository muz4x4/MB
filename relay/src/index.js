// The meeting place for Muz 4x4 races. Up to six phones join one race by its code, and
// everything a phone sends is passed on to the others. Nothing about a player is kept:
// only the seats and the race's track are held, and they are wiped ten minutes after the last phone leaves.
const SEATS = 6, SILENT = 15000, KEEP = 600000, PER_SECOND = 60;
const SITES = ['https://muz4x4.github.io'];
const CODE = /^\/race\/([A-HJ-NP-Z2-9]{5})$/, ID = /^[a-z0-9]{8,32}$/;
// Why a phone was turned away. A browser can read a close code, but not a refused connection.
const NO_RACE = 4004, FULL = 4009, TAKEN = 4003, REPLACED = 4001, LOST = 4000;

export default {
  fetch(request, env) {
    const url = new URL(request.url), code = url.pathname.match(CODE);
    if (url.pathname === '/') return new Response('The Muz 4x4 race relay is running.', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const origin = request.headers.get('Origin'), sites = env.EXTRA_SITE ? [...SITES, env.EXTRA_SITE] : SITES;
    if (!code || request.headers.get('Upgrade') !== 'websocket' || !sites.includes(origin) || !ID.test(url.searchParams.get('id') || '')) return new Response('Not found', { status: 404 });
    return env.RACE.get(env.RACE.idFromName(code[1]), { locationHint: 'oc' }).fetch(request);
  },
};

export class Race {
  constructor(state) {
    this.state = state; this.seen = new Map(); this.count = new Map(); this.seats = []; this.room = null;
    state.blockConcurrencyWhile(async () => { this.seats = (await state.storage.get('seats')) || []; this.room = (await state.storage.get('room')) || null; });
  }

  // Phones still in the race, longest-connected first. The first one is the host.
  here() { return this.state.getWebSockets().map(ws => ({ ws, ...ws.deserializeAttachment() })).filter(p => !p.gone).sort((a, b) => a.since - b.since || a.n - b.n); }
  send(ws, message) { try { ws.send(typeof message === 'string' || message instanceof Uint8Array ? message : JSON.stringify(message)); } catch { /* it is closing; the close is handled below */ } }
  tell(message, except) { const text = message instanceof Uint8Array ? message : JSON.stringify(message); for (const p of this.here()) if (p.ws !== except) this.send(p.ws, text); }

  // Take a phone out of the race now, without waiting for it to answer
  drop(ws, code, why) {
    const a = ws.deserializeAttachment(); if (a.gone) return; const before = this.here()[0]?.n;
    ws.serializeAttachment({ ...a, gone: true }); this.seen.delete(ws); this.count.delete(ws);
    try { ws.close(code, why); } catch { /* already closed */ }
    if (code === REPLACED) return;
    this.tell({ k: 'left', n: a.n }); const now = this.here()[0]; if (now && now.n !== before) this.tell({ k: 'host', n: now.n });
    if (!now) this.state.storage.setAlarm(Date.now() + KEEP);
  }

  async fetch(request) {
    const q = new URL(request.url).searchParams, id = q.get('id'), [client, ws] = Object.values(new WebSocketPair());
    const refuse = (code, why) => { ws.accept(); ws.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    this.sweep(); const old = this.here().find(p => p.id === id); if (old) this.drop(old.ws, REPLACED, 'Joined again');
    const here = this.here(), known = this.seats.includes(id), live = here.length > 0 || this.seats.length > 0;
    if (q.has('new') && live && !known) return refuse(TAKEN, 'That code is in use');
    if (!q.has('new') && !q.has('back') && !live) return refuse(NO_RACE, 'No race has that code');
    // A phone that comes back gets its own seat. Seats of phones that left are given away only when the rest are used.
    let n = this.seats.indexOf(id);
    if (n < 0) { n = this.seats.length < SEATS ? this.seats.length : this.seats.findIndex((_, i) => !here.some(p => p.n === i)); if (n < 0) return refuse(FULL, 'That race is full'); this.seats[n] = id; await this.state.storage.put('seats', this.seats); }
    await this.state.storage.deleteAlarm();
    const since = old ? old.since : Date.now(); this.state.acceptWebSocket(ws); ws.serializeAttachment({ n, id, since, info: null }); this.seen.set(ws, Date.now());
    const now = this.here(); this.send(ws, { k: 'you', n, now: Date.now(), host: now[0].n, room: this.room, who: now.filter(p => p.ws !== ws).map(p => ({ n: p.n, info: p.info })) });
    if (now[0].ws === ws) this.tell({ k: 'host', n }, ws);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Phones that went quiet without saying so: out of range, or locked in a pocket
  sweep() { const t = Date.now(); for (const p of this.here()) { if (!this.seen.has(p.ws)) this.seen.set(p.ws, t); else if (t - this.seen.get(p.ws) > SILENT) this.drop(p.ws, LOST, 'No signal'); } }

  async webSocketMessage(ws, message) {
    const me = ws.deserializeAttachment(); if (me.gone) return; const t = Date.now(); this.seen.set(ws, t);
    const c = this.count.get(ws); if (!c || t - c.t >= 1000) this.count.set(ws, { t, n: 1 }); else if (++c.n > PER_SECOND) return;
    if (typeof message !== 'string') {   // where a car is: passed on as it came, with the seat number in front
      if (message.byteLength > 120) return this.drop(ws, 1009, 'Too big');
      const out = new Uint8Array(message.byteLength + 4); out[0] = me.n; out.set(new Uint8Array(message), 4); return this.tell(out, ws);
    }
    if (message.length > 6000) return this.drop(ws, 1009, 'Too big');
    let d; try { d = JSON.parse(message); } catch { return; } if (!d || typeof d !== 'object') return;
    if (d.k === 'ping') { this.sweep(); return this.send(ws, { k: 'pong', t: d.t, now: t }); }
    if (d.k === 'bye') { this.seats[me.n] = ''; await this.state.storage.put('seats', this.seats); return this.drop(ws, 1000, 'Bye'); }
    if (d.k === 'room') { if (this.here()[0].ws !== ws || JSON.stringify(d.room || null).length > 2000) return; this.room = d.room || null; await this.state.storage.put('room', this.room); return this.tell({ k: 'room', room: this.room }, ws); }
    if (d.k === 'info') { if (JSON.stringify(d.info || null).length > 400) return; ws.serializeAttachment({ ...me, info: d.info }); return this.tell({ k: 'info', n: me.n, info: d.info }, ws); }
    if (d.k !== 'say') return;           // anything else between phones: a crash, a broken tree, a finish
    const out = { k: 'say', n: me.n, d: d.d }; if (Number.isInteger(d.to)) { const p = this.here().find(q => q.n === d.to); if (p) this.send(p.ws, out); } else this.tell(out, ws);
  }
  webSocketClose(ws) { this.drop(ws, 1000, 'Bye'); }
  webSocketError(ws) { this.drop(ws, 1011, 'Error'); }
  async alarm() { if (!this.here().length) { this.seats = []; this.room = null; await this.state.storage.deleteAll(); } }
}
