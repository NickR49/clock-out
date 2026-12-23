// Online play over PeerJS. The person who creates a match hosts it: their browser registers under the
// join code, everyone else connects to it directly, and the host passes each player's state on.
//
// Every player publishes one small object. Only the fields that changed are sent, each tagged with a
// counter so late packets never overwrite newer ones. Events (damage, knockouts, grenades) sit in a short
// list inside that object with sequence numbers, so nothing is applied twice.
const SILENCE = 20000; // long enough for a slow computer to load a map
const PREFIX = 'clock-out-game-', RATE = 45;
export const MAX_PLAYERS = 12;
export const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.random() * 31 | 0]).join('');
/** Extra PeerJS options, e.g. your own broker: <script>window.PEER_OPTIONS = {host:'example.com', port:443, secure:true}</script> */
const options = () => ({ ...(globalThis.PEER_OPTIONS || {}) });

const WHY = {
  'peer-unavailable': 'No match is using that code. Check it with whoever is hosting.',
  'unavailable-id': 'That code is already in use. Try creating the match again.',
  'browser-incompatible': 'This browser does not support peer to peer connections.',
  network: 'Lost contact with the matchmaking server.', 'server-error': 'The matchmaking server is not answering.', 'socket-error': 'The matchmaking server is not answering.',
};
export const canPlayOnline = () => !!globalThis.Peer && !!globalThis.RTCPeerConnection;

export class PeerLink {
  constructor() { this.mine = {}; this.vers = {}; this.q = 0; this.table = new Map(); this.conns = new Map(); this.dead = new Set(); this.kind = 'peer'; }
  /** host = true opens the room, otherwise joins it */
  open(code, host) {
    this.host = host; this.code = code;
    return new Promise((ok, bad) => {
      if (!canPlayOnline()) return bad(new Error('Online play is not available on this page.'));
      const id = PREFIX + code.toLowerCase(), peer = this.peer = host ? new globalThis.Peer(id, options()) : new globalThis.Peer(options());
      let open = false; const fail = m => { if (open) return; open = true; clearTimeout(t); this.leave(); bad(new Error(m)); };
      const t = setTimeout(() => fail('Could not connect. A strict firewall may be blocking direct connections.'), 15000);
      const done = () => { open = true; clearTimeout(t); this.timer = setInterval(() => this.flush(), RATE); ok(this); };
      peer.on('error', e => fail(WHY[e.type] || 'Could not connect: ' + e.type));
      peer.on('disconnected', () => { if (!this.closed) setTimeout(() => !this.closed && !peer.destroyed && peer.disconnected && peer.reconnect(), 2000); }); // the broker is only needed for new arrivals
      peer.on('open', me => {
        this.id = me;
        if (host) { peer.on('connection', c => this.accept(c)); done(); return; }
        const c = peer.connect(id, { serialization: 'json', reliable: false });
        c.on('data', m => { if (m && m.full) { this.reason = 'The match is full.'; fail(this.reason); return; } if (!open) { this.watch(c); done(); } this.take(m); });
        c.on('open', () => { this.conns.set(id, { c, sent: {} }); });
        c.on('close', () => this.drop('The host left the match.'));
      });
    });
  }
  watch(c) { this.heard = performance.now(); let beat = this.heard; this.alive = setInterval(() => { const t = performance.now(); if (t - beat > 3500) this.heard = t; beat = t; if (t - this.heard > SILENCE) this.drop('Lost the connection to the host.'); }, 1500); }
  drop(why) { if (this.closed) return; this.reason = why; this.leave(); this.onLost?.(why); }
  accept(c) {
    c.on('open', () => {
      if (this.conns.size >= MAX_PLAYERS - 1) { c.send({ full: 1 }); setTimeout(() => c.close(), 500); return; }
      const link = { c, sent: {}, heard: performance.now() }; this.conns.set(c.peer, link);
      c.send({ i: this.id, q: 0, d: {} });
      c.on('data', m => { link.heard = performance.now(); if (m && m.d) this.take({ i: c.peer, q: m.q, d: m.d }); }); // a player may only speak for itself
    });
    c.on('close', () => this.gone(c.peer)); c.on('error', () => this.gone(c.peer));
  }
  gone(id) { this.dead.add(id); this.conns.delete(id); if (!this.table.delete(id)) return; for (const l of this.conns.values()) l.c.open && l.c.send({ bye: id }); }
  take(m) {
    if (!m || typeof m !== 'object') return; this.heard = performance.now();
    if (m.bye) { this.dead.add(m.bye); this.table.delete(m.bye); return; }
    if (typeof m.i !== 'string' || !m.d || typeof m.d !== 'object' || m.i === this.id || this.dead.has(m.i)) return;
    let e = this.table.get(m.i); if (!e) this.table.set(m.i, e = { p: {}, v: {} });
    for (const k of Object.keys(m.d)) if (!(e.v[k] >= m.q)) { e.v[k] = m.q; e.p[k] = m.d[k]; }
  }
  set(p) { this.q++; for (const k in p) if (JSON.stringify(p[k]) !== JSON.stringify(this.mine[k])) { this.mine[k] = p[k]; this.vers[k] = this.q; } }
  flush() {
    const now = performance.now(), late = now - (this.beat || now) > 2000; this.beat = now; // a pause of our own, such as loading a map, is nobody else's silence
    for (const [id, l] of this.conns) {
      if (late) l.heard = now; if (this.host && now - l.heard > SILENCE) { l.c.close(); this.gone(id); continue; }
      if (!l.c.open || (l.c.dataChannel?.bufferedAmount || 0) > 60000) continue;
      this.diff(l, this.id, this.mine, this.vers);
      if (this.host) for (const [i, e] of this.table) if (i !== id) this.diff(l, i, e.p, e.v);
    }
  }
  diff(l, i, p, v) { const s = l.sent[i] ||= {}, d = {}; let q = 0, any = false; for (const k in p) if (s[k] !== v[k]) { d[k] = p[k]; s[k] = v[k]; q = Math.max(q, v[k]); any = true; } if (any) { try { l.c.send({ i, q, d }); } catch { /* closing */ } } }
  peers() { return [{ id: this.id, me: true, p: this.mine }, ...[...this.table].map(([id, e]) => ({ id, me: false, p: e.p }))]; }
  leave() { this.closed = true; clearInterval(this.timer); clearInterval(this.alive); this.conns.clear(); this.table.clear(); this.peer?.destroy(); }
}

/** Practice against bots, no network. */
export class SoloLink {
  constructor() { this.kind = 'solo'; this.host = true; this.id = 'me'; this.mine = {}; }
  async open() { return this; }
  set(p) { Object.assign(this.mine, p); }
  peers() { return [{ id: 'me', me: true, p: this.mine }]; }
  leave() {}
}
