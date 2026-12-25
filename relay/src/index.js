// The meeting place for Muz 4x4 races. Up to six phones join one race by its code, and
// everything a phone sends is passed on to the others. Nothing about a player is kept:
// only the seats and the race's track are held, and they are wiped ten minutes after the last phone leaves.
const SEATS = 6, SILENT = 15000, KEEP = 600000, PER_SECOND = 60;
const SITES = ['https://muz4x4.github.io'];
const CODE = /^\/race\/([A-HJ-NP-Z2-9]{5})$/, ID = /^[a-z0-9]{8,32}$/;
// Why a phone was turned away. A browser can read a close code, but not a refused connection.
const NO_RACE = 4004, FULL = 4009, TAKEN = 4003, REPLACED = 4001, LOST = 4000, OFF = 4010, CHANGED = 4011;
// Asks the switch whether racing is on, and which race code it is for. ask can also say who is racing, so that the switch knows the relay is in use.
const VERSION = 2, switchOf = env => env.SWITCH.get(env.SWITCH.idFromName('switch'));
const askSwitch = async (env, ask) => (await switchOf(env).fetch('https://switch/inside', { method: 'POST', body: JSON.stringify(ask) })).json();
const turnAway = (code, why) => { const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.close(code, why); return new Response(null, { status: 101, webSocket: client }); };

export default {
  async fetch(request, env) {
    const url = new URL(request.url), code = url.pathname.match(CODE);
    if (url.pathname === '/' && request.method === 'GET') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
    // The owner's on and off switch. Only this relay's own page may use it.
    if (url.pathname === '/switch' && (request.method === 'GET' || (request.method === 'POST' && request.headers.get('Origin') === url.origin))) return switchOf(env).fetch(request);
    const origin = request.headers.get('Origin'), sites = env.EXTRA_SITE ? [...SITES, env.EXTRA_SITE] : SITES;
    // The game's list of servers: is this one on, is the race code still right, and the owner's buttons
    if (url.pathname === '/own' && request.headers.get('Upgrade') === 'websocket' && sites.includes(origin)) return switchOf(env).fetch(request);
    if (!code || request.headers.get('Upgrade') !== 'websocket' || !sites.includes(origin) || !ID.test(url.searchParams.get('id') || '')) return new Response('Not found', { status: 404 });
    const st = await askSwitch(env, { join: 1 }); if (!st.on) return turnAway(OFF, 'Switched off');
    // Once the owner has a lasting race code, it is the only one, and anyone who has it can come in first
    if (st.room) { if (st.room !== code[1]) return turnAway(CHANGED, 'New race code'); url.searchParams.set('any', '1'); }
    return env.RACE.get(env.RACE.idFromName(code[1]), { locationHint: 'oc' }).fetch(new Request(url, request));
  },
};

export class Race {
  constructor(state, env) {
    this.state = state; this.env = env; this.checked = Date.now(); this.heard = 0; this.seen = new Map(); this.count = new Map(); this.seats = []; this.room = null; this.owner = '';
    state.blockConcurrencyWhile(async () => { this.seats = (await state.storage.get('seats')) || []; this.room = (await state.storage.get('room')) || null; this.owner = (await state.storage.get('owner')) || ''; });
  }

  // Phones still in the race. The first one is the host: the relay's owner, or whoever opened the race, while they are here, or else the one that has been here longest.
  here() { return this.state.getWebSockets().map(ws => ({ ws, ...ws.deserializeAttachment() })).filter(p => !p.gone).sort((a, b) => (b.own || 0) - (a.own || 0) || (b.id === this.owner) - (a.id === this.owner) || a.since - b.since || a.n - b.n); }
  send(ws, message) { try { ws.send(typeof message === 'string' || message instanceof Uint8Array ? message : JSON.stringify(message)); } catch { /* it is closing; the close is handled below */ } }
  tell(message, except) { const text = message instanceof Uint8Array ? message : JSON.stringify(message); for (const p of this.here()) if (p.ws !== except) this.send(p.ws, text); }

  // Take a phone out of the race now, without waiting for it to answer
  drop(ws, code, why) {
    const a = ws.deserializeAttachment(); if (a.gone) return; const before = this.here()[0]?.n;
    ws.serializeAttachment({ ...a, gone: true }); this.seen.delete(ws); this.count.delete(ws);
    try { ws.close(code, why); } catch { /* already closed */ }
    if (code === REPLACED) return;
    this.tell({ k: 'left', n: a.n }); const now = this.here()[0]; if (now && now.n !== before) this.tell({ k: 'host', n: now.n });
    if (!now) { this.state.storage.setAlarm(Date.now() + KEEP); this.state.waitUntil(this.report()); }
  }

  // How many are here, and roughly how much of the day's free allowance they have used: twenty messages count as one request
  report() { const used = Math.ceil(this.heard / 20) + 1; this.heard = 0; return askSwitch(this.env, { people: this.here().length, used }); }

  async fetch(request) {
    const url = new URL(request.url), q = url.searchParams, id = q.get('id'), [client, ws] = Object.values(new WebSocketPair()), refuse = turnAway;
    this.sweep(); const old = this.here().find(p => p.id === id); if (old) this.drop(old.ws, REPLACED, 'Joined again');
    const here = this.here(), known = this.seats.includes(id), live = here.length > 0 || this.seats.length > 0;
    if (q.has('new') && !q.has('any') && live && !known) return refuse(TAKEN, 'That code is in use');
    if (!q.has('new') && !q.has('back') && !q.has('any') && !live) return refuse(NO_RACE, 'No race has that code');
    // A phone that comes back gets its own seat. Seats of phones that left are given away only when the rest are used.
    let n = this.seats.indexOf(id);
    if (n < 0) { n = this.seats.length < SEATS ? this.seats.length : this.seats.findIndex((_, i) => !here.some(p => p.n === i)); if (n < 0) return refuse(FULL, 'That race is full'); this.seats[n] = id; await this.state.storage.put('seats', this.seats); }
    if (!this.owner) { this.owner = id; await this.state.storage.put('owner', id); }
    await this.state.storage.deleteAlarm();
    const since = old ? old.since : Date.now(); this.state.acceptWebSocket(ws); ws.serializeAttachment({ n, id, since, info: null, own: old ? old.own : 0, room: url.pathname.slice(6) }); this.seen.set(ws, Date.now());
    const now = this.here(); this.send(ws, { k: 'you', n, now: Date.now(), host: now[0].n, room: this.room, who: now.filter(p => p.ws !== ws).map(p => ({ n: p.n, info: p.info })) });
    if (now[0].ws === ws) this.tell({ k: 'host', n }, ws);
    return new Response(null, { status: 101, webSocket: client });
  }

  // Phones that went quiet without saying so: out of range, or locked in a pocket
  sweep() { const t = Date.now(); for (const p of this.here()) { if (!this.seen.has(p.ws)) this.seen.set(p.ws, t); else if (t - this.seen.get(p.ws) > SILENT) this.drop(p.ws, LOST, 'No signal'); } }

  async webSocketMessage(ws, message) {
    const me = ws.deserializeAttachment(); if (me.gone) return; const t = Date.now(); this.seen.set(ws, t); this.heard++;
    const c = this.count.get(ws); if (!c || t - c.t >= 1000) this.count.set(ws, { t, n: 1 }); else if (++c.n > PER_SECOND) return;
    if (typeof message !== 'string') {   // where a car is: passed on as it came, with the seat number in front
      if (message.byteLength > 120) return this.drop(ws, 1009, 'Too big');
      const out = new Uint8Array(message.byteLength + 4); out[0] = me.n; out.set(new Uint8Array(message), 4); return this.tell(out, ws);
    }
    if (message.length > 6000) return this.drop(ws, 1009, 'Too big');
    let d; try { d = JSON.parse(message); } catch { return; } if (!d || typeof d !== 'object') return;
    if (d.k === 'ping') {
      this.sweep(); if (t - this.checked > 20000) { this.checked = t; const st = await this.report(), moved = st.room && st.room !== me.room; if (!st.on || moved) { for (const p of this.here()) this.drop(p.ws, st.on ? CHANGED : OFF, st.on ? 'New race code' : 'Switched off'); return; } }   // switched off, or given a new code, during a race
      return this.send(ws, { k: 'pong', t: d.t, now: t });
    }
    if (d.k === 'own') {   // the owner runs the races, whoever came in first
      if (me.own || !(await askSwitch(this.env, { key: String(d.key || '') })).own) return; const was = this.here()[0]?.n, a = ws.deserializeAttachment(); if (a.gone) return; ws.serializeAttachment({ ...a, own: 1 }); const now = this.here()[0].n; if (now !== was) this.tell({ k: 'host', n: now }); return;
    }
    if (d.k === 'bye') { this.seats[me.n] = ''; await this.state.storage.put('seats', this.seats); return this.drop(ws, 1000, 'Bye'); }
    if (d.k === 'room') { if (this.here()[0].ws !== ws || JSON.stringify(d.room || null).length > 2000) return; this.room = d.room || null; await this.state.storage.put('room', this.room); return this.tell({ k: 'room', room: this.room }, ws); }
    if (d.k === 'info') { if (JSON.stringify(d.info || null).length > 400) return; ws.serializeAttachment({ ...me, info: d.info }); return this.tell({ k: 'info', n: me.n, info: d.info }, ws); }
    if (d.k !== 'say') return;           // anything else between phones: a crash, a broken tree, a finish
    const out = { k: 'say', n: me.n, d: d.d }; if (Number.isInteger(d.to)) { const p = this.here().find(q => q.n === d.to); if (p) this.send(p.ws, out); } else this.tell(out, ws);
  }
  webSocketClose(ws) { this.drop(ws, 1000, 'Bye'); }
  webSocketError(ws) { this.drop(ws, 1011, 'Error'); }
  async alarm() { if (!this.here().length) { this.seats = []; this.room = null; this.owner = ''; await this.state.storage.deleteAll(); } }
}

// Remembers whether the relay is on, checks the owner's password, and keeps the lasting race code. The password itself is never kept, only a salted hash of it.
// Five wrong guesses from one place, or sixty in all, and guessing stops for an hour. The switch stays as it was.
// A device that gives the right password gets a key of its own, so the game never has to keep the password. Changing the password cancels every key.
const HOUR = 3600000, IDLE = HOUR + 300000, FREE = 100000, KEYS = 12, hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), day = () => new Date().toISOString().slice(0, 10);
const ROOM = /^[A-HJ-NP-Z2-9]{5}$/, RACECODE = /^[A-HJ-NP-Z2-9]{6}$/;
export class Switch {
  constructor(state) { this.state = state; }
  async hash(code, salt) { const e = new TextEncoder(), key = await crypto.subtle.importKey('raw', e.encode(code), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(salt), iterations: 10000 }, key, 256)); }
  async digest(key) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))); }
  get store() { return this.state.storage; }
  async all() { const m = await this.store.get(['own', 'on', 'race', 'keys', 'since', 'last', 'people', 'use']); return { own: m.get('own') || null, on: !!m.get('on'), race: m.get('race') || null, keys: m.get('keys') || {}, since: m.get('since') || 0, last: m.get('last') || 0, people: m.get('people') || { n: 0, at: 0 }, use: m.get('use')?.day === day() ? m.get('use') : { day: day(), n: 0 } }; }
  // What anyone with the address may know. The owner's name is only for people who have the race code.
  open(s, room) { const match = s.race ? s.race.room === room : null; return { v: VERSION, set: !!s.own, on: s.on, match, name: match ? s.race.name : '' }; }
  // What only the owner may know
  full(s) { const now = Date.now(); return { v: VERSION, own: true, set: true, on: s.on, race: s.race?.code || '', name: s.race?.name || '', up: s.on && s.since ? now - s.since : 0, people: now - s.people.at < 45000 ? s.people.n : 0, used: Math.round(s.use.n), free: FREE }; }
  tellAll(s) { for (const ws of this.state.getWebSockets()) { const a = ws.deserializeAttachment() || {}; try { ws.send(JSON.stringify({ k: 'st', ...(a.own ? this.full(s) : this.open(s, a.room)) })); } catch { /* closing */ } } }
  async plan() { const s = await this.all(), next = s.on ? Math.max(s.last, s.since) + IDLE : 0, tries = (await this.store.list({ prefix: 'try', limit: 1 })).size; if (next || tries) await this.store.setAlarm(Math.max(Date.now() + 1000, Math.min(next || 1e15, tries ? Date.now() + HOUR + 1000 : 1e15))); }

  // Racing that is on always has an hour running, also when it was turned on by the older software
  async watch(s) { if (!s.on) return; if (!s.since) { s.since = Date.now(); await this.store.put('since', s.since); } if (!(await this.store.getAlarm())) await this.plan(); }

  async fetch(request) {
    const url = new URL(request.url), ip = request.headers.get('CF-Connecting-IP') || '?';
    if (url.pathname === '/own') {
      const [client, ws] = Object.values(new WebSocketPair()); if (this.state.getWebSockets().length > 100) { ws.accept(); ws.close(1013, 'Busy'); return new Response(null, { status: 101, webSocket: client }); }
      this.state.acceptWebSocket(ws); const room = url.searchParams.get('room') || ''; ws.serializeAttachment({ ip, room: ROOM.test(room) ? room : '', n: 0 }); const s = await this.all(); await this.count(s, 1); ws.send(JSON.stringify({ k: 'st', ...this.open(s, room) })); return new Response(null, { status: 101, webSocket: client });
    }
    return this.state.blockConcurrencyWhile(async () => {
      const s = await this.all(); await this.watch(s); if (url.pathname === '/inside') return Response.json(await this.inside(s, await request.json()));
      const say = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } }); if (request.method !== 'POST') return say(this.open(s, ''));
      let d; try { d = JSON.parse((await request.text()).slice(0, 1000)); } catch { return say({ ...this.open(s, ''), error: 'That did not arrive properly. Try again.' }, 400); }
      const r = await this.act(s, d, ip); return say(r, r.error ? 403 : 200);
    });
  }
  async count(s, n) { s.use.n += n; await this.store.put('use', s.use); }
  // From the races: someone is joining, or how many are racing now, or is this device's key the owner's
  async inside(s, d) {
    if (d.key !== undefined) return { own: await this.knows(s, d.key) }; const now = Date.now();
    if (d.people !== undefined) { s.people = { n: d.people, at: now }; await this.store.put('people', s.people); } await this.count(s, d.used || 1);
    if (s.on && (d.join || d.people > 0) && now - s.last > 300000 || d.people === 0) await this.store.put('last', now);   // the hour starts again
    return { on: s.on, room: s.race?.room || '' };
  }
  async knows(s, key) { return typeof key === 'string' && /^[0-9a-f]{48}$/.test(key) && Object.hasOwn(s.keys, await this.digest(key)); }

  // Everything the owner can do, from the relay's page or from the game
  async act(s, d, ip) {
    d = d && typeof d === 'object' ? d : {}; const no = (error, more) => ({ ...this.open(s, ''), error, ...more }), now = Date.now(), pass = String(d.pass ?? d.code ?? '').trim(); let key = '';
    if (d.key) { if (!(await this.knows(s, d.key))) return no('This device needs your server password again.', { bad: 'key' }); }
    else {
      if (pass.length < 6 || pass.length > 64) return no('Use a password of 6 to 64 characters.');
      if (!s.own) { if (d.sure === false) return no('This server has no password yet.', { bad: 'new' }); await this.setPass(s, pass); d.on = true; }
      else {
        const who = 'try:' + ip, fresh = t => (t && now - t.at < HOUR ? t : { n: 0, at: now }), mine = fresh(await this.store.get(who)), every = fresh(await this.store.get('try')); if (mine.n >= 5 || every.n >= 60) return no('Too many wrong passwords. Wait an hour, then try again.');
        if ((await this.hash(pass, s.own.salt)) !== s.own.hash) { mine.n++; every.n++; await this.store.put({ [who]: mine, try: every }); await this.plan(); return no('That is not the password. Nothing was changed.', { bad: 'pass' }); } await this.store.delete(who);
      }
      if (d.newpass !== undefined) { const p = String(d.newpass).trim(); if (p.length < 6 || p.length > 64) return no('Use a new password of 6 to 64 characters.'); await this.setPass(s, p); s.keys = {}; await this.store.put('keys', {}); for (const ws of this.state.getWebSockets()) ws.serializeAttachment({ ...ws.deserializeAttachment(), own: 0 }); }
      if (d.remember) { key = hex(crypto.getRandomValues(new Uint8Array(24))); s.keys[await this.digest(key)] = now; const old = Object.entries(s.keys).sort((a, b) => b[1] - a[1]).slice(0, KEYS); s.keys = Object.fromEntries(old); await this.store.put('keys', s.keys); }
    }
    if (d.forget && d.key) { delete s.keys[await this.digest(d.key)]; await this.store.put('keys', s.keys); return { ...this.open(s, ''), forgot: true }; }
    // A first race code never replaces one that another of the owner's devices has already set
    const race = d.race, name = d.name === undefined ? s.race?.name || '' : String(d.name).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
    if (race && RACECODE.test(race.code) && ROOM.test(race.room) && (!s.race || race.fresh)) { s.race = { code: race.code, room: race.room, name }; await this.store.put('race', s.race); } else if (s.race && name !== s.race.name) { s.race.name = name; await this.store.put('race', s.race); }
    if (typeof d.on === 'boolean' && (d.on !== s.on || d.on)) { if (d.on && !s.on || !s.since) { s.since = now; await this.store.put('since', now); } s.on = d.on; s.last = now; await this.store.put({ on: s.on, last: now }); await this.plan(); }
    this.tellAll(s); return { ...this.full(s), ...(key ? { key } : {}) };
  }
  async setPass(s, pass) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); s.own = { salt, hash: await this.hash(pass, salt) }; await this.store.put('own', s.own); }

  async webSocketMessage(ws, message) {
    const a = ws.deserializeAttachment() || {}; if (typeof message !== 'string' || message.length > 1000 || ++a.n > 200) return ws.close(1008, 'Too much'); ws.serializeAttachment(a); let d; try { d = JSON.parse(message); } catch { return; }
    await this.state.blockConcurrencyWhile(async () => { const s = await this.all(); await this.watch(s); const r = await this.act(s, d, a.ip); ws.serializeAttachment({ ...a, own: r.own ? 1 : 0 }); ws.send(JSON.stringify({ k: 'did', id: d?.id, ...r })); });
  }
  webSocketClose(ws) { try { ws.close(1000); } catch { /* closed already */ } }
  // Forgets who guessed, and turns racing off once nobody has been connected for an hour
  async alarm() {
    const now = Date.now(), old = [...await this.store.list({ prefix: 'try' })].filter(([, v]) => now - v.at >= HOUR).map(([k]) => k); if (old.length) await this.store.delete(old);
    const s = await this.all(); if (s.on && now - Math.max(s.last, s.since) >= IDLE) { if (s.people.n && now - s.people.at < 45000) await this.store.put('last', now); else { s.on = false; await this.store.put('on', false); this.tellAll(s); } } await this.plan();
  }
}

// The relay's own page: the owner's switch, and how the relay is going
const PAGE = `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Muz 4x4 race server</title>
<style>
  body{margin:0;background:#171a1c;color:#f3f1ec;font:17px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  main{max-width:420px;margin:0 auto;padding:40px 24px}h1{font-size:26px;margin:0 0 4px}#state{font-size:20px;font-weight:700;margin:14px 0}.on{color:#5fd38a}.off{color:#ff8a80}
  label{display:block;margin:18px 0 6px}input{box-sizing:border-box;width:100%;height:50px;padding:0 14px;border-radius:12px;border:1px solid #777;background:#0b0b0b;color:#fff;font:inherit}
  button{width:100%;min-height:52px;margin-top:14px;border:0;border-radius:12px;background:#ffb02e;color:#221700;font:inherit;font-weight:800}button.alt{background:#2b3033;color:#f3f1ec}button:disabled{opacity:.5}#msg{min-height:1.5em;margin-top:14px}[hidden]{display:none!important}
  dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:18px 0}dt{color:#c4c3bd}dd{margin:0;text-align:right;font-weight:600}details{margin-top:22px}summary{min-height:44px;line-height:44px}
</style></head><body><main>
<h1>Muz 4x4 race server</h1><div id="state" role="status">Checking…</div>
<form id="f" hidden><p id="why"></p><label for="code">Your server password</label><input id="code" type="password" autocomplete="current-password" minlength="6" maxlength="64" required>
<div id="twice"><label for="again">Type it again</label><input id="again" type="password" autocomplete="new-password" maxlength="64"></div><button id="go"></button></form>
<div id="own" hidden><dl><dt>On for</dt><dd id="up"></dd><dt>Racing now</dt><dd id="people"></dd><dt>Race code</dt><dd id="race"></dd><dt>Free allowance left today</dt><dd id="left"></dd></dl>
<p id="note"></p><button id="flip"></button>
<details><summary>Race code and password</summary><button class="alt" id="fresh">Make a new race code</button><p>Everyone you invited needs a new invite after that. Your own devices pick the new code up by themselves.</p>
<label for="next">New password</label><input id="next" type="password" autocomplete="new-password" maxlength="64"><button class="alt" id="change">Change the password</button><p>Your devices then need the new password once each.</p></details></div>
<p id="msg" role="status"></p>
</main><script>
  const $ = id => document.getElementById(id), SET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = null, pass = '';
  const span = m => { m = Math.floor(m / 60000); return m < 1 ? 'less than a minute' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + m % 60 + ' min'; };
  function show(d) {
    s = d; $('state').textContent = !d.set ? 'Not set up yet' : d.on ? 'Racing is ON' : 'Racing is OFF'; $('state').className = d.on ? 'on' : 'off'; $('f').hidden = !!d.own; $('own').hidden = !d.own; $('twice').hidden = d.set;
    $('why').textContent = d.set ? 'Type it to turn racing on or off, and to see how the server is going.' : 'Choose a password of 6 or more characters that only you know. You will need it to turn racing on and off.'; $('go').textContent = d.set ? 'Open' : 'Save the password and turn on'; if (!d.own) return;
    const left = Math.max(0, d.free - d.used), h = left / 16700; $('up').textContent = d.on ? d.up ? span(d.up) : 'not known' : 'off'; $('people').textContent = d.people || 'nobody'; $('race').textContent = d.race || 'none yet'; $('left').textContent = 'about ' + Math.floor(left / d.free * 100) + '%'; $('flip').textContent = d.on ? 'Turn off' : 'Turn on';
    $('note').textContent = 'An estimate: enough for about ' + (h < 1 ? Math.round(h * 60) + ' minutes' : Math.round(h * 2) / 2 + ' hours') + ' of six-player racing. It starts again at 10 am Brisbane time, and counts only this game. Racing turns itself off after about an hour with nobody connected.';
  }
  const ask = async o => { const r = await fetch('/switch', o); return r.json(); };
  async function act(o, done) { $('msg').textContent = ''; for (const b of document.querySelectorAll('button')) b.disabled = true; try { const d = await ask({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass, ...o }) }); if (d.error) $('msg').textContent = d.error; else { show(d); $('msg').textContent = done || ''; } return !d.error; } catch (x) { $('msg').textContent = 'The server did not answer. Check the internet and try again.'; } finally { for (const b of document.querySelectorAll('button')) b.disabled = false; } }
  // The race code is made here, with the name of the room it opens, in the same way as the game does it
  async function makeCode() { const pick = crypto.getRandomValues(new Uint8Array(6)), code = [...pick].map(v => SET[v % 31]).join(''), e = new TextEncoder(), raw = await crypto.subtle.importKey('raw', e.encode(code), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('muz-4x4-race'), iterations: 400000 }, raw, 384)); return { code, room: [...b.slice(32, 37)].map(v => SET[v % 31]).join(''), fresh: true }; }
  $('f').onsubmit = async e => { e.preventDefault(); const first = !s.set; if (first && $('code').value !== $('again').value) { $('msg').textContent = 'The two passwords are different. Type them again.'; return; } pass = $('code').value; if (await act({}, first ? 'Saved. Racing is on.' : '')) $('code').value = $('again').value = ''; };
  $('flip').onclick = () => act({ on: !s.on }, s.on ? 'Racing is off. A race in progress ends within half a minute.' : 'Racing is on.');
  let sure = 0; $('fresh').onclick = async () => { if (Date.now() - sure > 4000) { sure = Date.now(); $('fresh').textContent = 'Tap again to replace the code'; setTimeout(() => { $('fresh').textContent = 'Make a new race code'; }, 4000); return; } sure = 0; $('fresh').textContent = 'Make a new race code'; act({ race: await makeCode() }, 'There is a new race code. Send new invites from the game.'); };
  $('change').onclick = async () => { const n = $('next').value; if (await act({ newpass: n }, 'The password is changed.')) { pass = n.trim(); $('next').value = ''; } };
  ask().then(show).catch(() => { $('state').textContent = 'The server did not answer. Reload the page to try again.'; });
  setInterval(() => { if (s && s.own && !document.hidden) act({}); }, 60000);
</script></body></html>`;
