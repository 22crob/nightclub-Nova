// Medieval music made in code: plucked lute, recorder, drone and a hand drum.
// Greensleeves and Scarborough Fair are old traditional tunes; the two dances
// for opening hours are written for this game.
// Notes: [pitch, length in eighths]. Pitches are semitones above A3, null rests.
const N = { c: 3, d: 5, e: 7, f: 8, g: 10, a: 12, b: 14 };
// "a2 b c'1.5" -> notes; ' is an octave up, , an octave down, # sharp, - a rest
const tune = (s) => s.trim().split(/[\s|]+/).map((w) => {
  const [, n, sharp, oct, len] = w.match(/^([a-g-])(#?)([',]?)([\d.]*)$/);
  return [n === '-' ? null : N[n] + (sharp ? 1 : 0) + (oct === "'" ? 12 : oct === ',' ? -12 : 0), +(len || 1)];
});
const CHORDS = { Am: [0, 7, 12, 15], C: [3, 10, 15, 19], Dm: [-7, 5, 8, 12], E: [-5, 7, 11, 14], F: [-4, 3, 8, 12], G: [-2, 5, 10, 14] };

export const TUNES = {
  greensleeves: { eighth: 0.27, bar: 6, calm: true, pickup: 2,
    notes: tune(`a2 | c'4 d'2 | e'3 f' e'2 | d'4 b2 | g3 a b2 | c'4 a2 | a3 g# a2 | b4 g#2 | e4 a2 |
      c'4 d'2 | e'3 f' e'2 | d'4 b2 | g3 a b2 | c'3 b a2 | g#3 f# g#2 | a6 | a4 -2 |
      g'6 | g'3 f#' e'2 | d'4 b2 | g3 a b2 | c'4 a2 | a3 g# a2 | b4 g#2 | e6 |
      g'6 | g'3 f#' e'2 | d'4 b2 | g3 a b2 | c'3 b a2 | g#3 f# g#2 | a6 | a6`),
    chords: 'Am Am G G Am Am E E Am Am G G Am E Am Am C C G G Am Am E E C C G G Am E Am Am' },
  scarborough: { eighth: 0.29, bar: 6, calm: true, pickup: 0,
    notes: tune(`d4 d2 | a4 a2 | e3 f e2 | d6 | -2 a2 c'2 | d'4 c'2 | a2 b2 g2 | a6 | -4 d'2 | d'4 d'2 | c'4 a2 |
      a2 g2 f2 | e2 c4 | d4 a2 | g4 f2 | e2 d2 c2 | d6 | d4 -2`),
    chords: 'Dm Dm C Dm Dm Dm G Am Dm Dm F F C Dm G C Dm Dm' },
  marketJig: { eighth: 0.165, bar: 6, pickup: 0,
    notes: tune(`d e f g f e | a2 f d2 a | g a g f e d | e2 c e3 | d e f g f e | a2 b c'2 a | g f e f e c | d3 d3 |
      a b c' d'2 a | c'2 a g2 e | f g a g f e | d2 e f3 | a b c' d'2 a | c'2 d' e'2 c' | a g f e d c | d3 d3`),
    chords: 'Dm Dm G C Dm Am C Dm Dm C Dm Dm Dm C Dm Dm' },
  fairDance: { eighth: 0.175, bar: 6, pickup: 0,
    notes: tune(`a2 a g2 e | a b c' b2 a | g2 e g a b | c' b a b3 | a2 a g2 e | a b c' d'2 b | c' b a g2 b | a3 a3 |
      e'2 c' d'2 b | c'2 a b2 g | a b c' d' c' b | e'3 e'3 | e'2 c' d'2 b | c'2 a b2 g | a g e g a b | a3 a3`),
    chords: 'Am Am G G Am G G Am C G Am E C G G Am' },
};
const CALM = ['scarborough', 'greensleeves'], LIVELY = ['marketJig', 'fairDance'];
const LOUD = 0.8;
const hz = (n) => 220 * 2 ** (n / 12);

// A plucked string (Karplus-Strong), worked out once per pitch.
const strings = new Map();
function pluck(ctx, n) {
  const id = `${ctx.sampleRate}:${n}`;
  if (strings.has(id)) return strings.get(id);
  const sr = ctx.sampleRate, len = Math.floor(sr * 1.7), period = sr / hz(n), size = Math.floor(period), ring = new Float32Array(size);
  let soft = 0;
  for (let i = 0; i < size; i++) ring[i] = soft = soft * 0.45 + (Math.random() * 2 - 1) * 0.55;
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  for (let i = 0, p = 0; i < len; i++, p = (p + 1) % size) {
    d[i] = ring[p] * Math.min(1, (len - i) / 2000);
    ring[p] = 0.4975 * (ring[p] + ring[(p + 1) % size]);
  }
  const out = { buf, rate: (size - 0.5) / period }; // the softening step shortens each loop by half a sample
  strings.set(id, out);
  return out;
}

export class Band {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = LOUD;
    this.master.connect(out);
    // a stone room's echo
    const sr = ctx.sampleRate, room = ctx.createBuffer(2, sr * 1.6, sr);
    for (let c = 0; c < 2; c++) {
      const d = room.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.5;
    }
    const echo = ctx.createConvolver(), wet = ctx.createGain();
    echo.buffer = room;
    wet.gain.value = 0.22;
    this.master.connect(echo).connect(wet).connect(out);
    this.hit = ctx.createBuffer(1, sr * 0.1, sr);
    const h = this.hit.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = (Math.random() * 2 - 1) * (1 - i / h.length) ** 4;
  }

  lute(n, at, vol) {
    const { buf, rate } = pluck(this.ctx, n), s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf;
    // the string is a whole number of samples long; nudge it back in tune
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(this.master);
    s.start(at);
  }

  recorder(n, at, len, vol) {
    const c = this.ctx, g = c.createGain(), wob = c.createOscillator(), depth = c.createGain();
    wob.frequency.value = 5;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(len > 0.5 ? hz(n) * 0.006 : 0, at + 0.4);
    wob.connect(depth);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.04);
    g.gain.setValueAtTime(vol * 0.85, at + Math.max(0.05, len * 0.8));
    g.gain.linearRampToValueAtTime(0.0001, at + len * 0.98);
    g.connect(this.master);
    for (const [mul, v] of [[2, 1], [4, 0.12], [6, 0.05]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.frequency.value = hz(n) * mul;
      og.gain.value = v;
      depth.connect(o.frequency);
      o.connect(og).connect(g);
      o.start(at);
      o.stop(at + len);
    }
    wob.start(at);
    wob.stop(at + len);
  }

  drum(at, deep, vol) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (deep ? 0.28 : 0.1));
    g.connect(this.master);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(deep ? 130 : 260, at);
    o.frequency.exponentialRampToValueAtTime(deep ? 62 : 180, at + 0.1);
    o.connect(g);
    o.start(at);
    o.stop(at + 0.3);
    const s = c.createBufferSource(), sg = c.createGain();
    s.buffer = this.hit;
    sg.gain.value = vol * (deep ? 0.12 : 0.3);
    s.connect(sg).connect(this.master);
    s.start(at);
  }

  drone(n, at, len, vol) {
    const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.value = hz(n);
    f.frequency.value = 420;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.15);
    g.gain.setValueAtTime(vol, at + len - 0.15);
    g.gain.linearRampToValueAtTime(0.0001, at + len);
    o.connect(f).connect(g).connect(this.master);
    o.start(at);
    o.stop(at + len);
  }

  // Every sound in one pass of a tune, as [beat time, play function].
  score(name, pass) {
    const t = TUNES[name], e = t.eighth, list = [], lead = pass % 2 === 0;
    let at = 0;
    for (const [n, len] of t.notes) {
      const s = at * e, d = len * e;
      if (n !== null) {
        if (lead || !t.calm) list.push([s, (w) => this.recorder(n, w, d, t.calm ? 0.085 : 0.075)]);
        if (!lead || !t.calm) list.push([s, (w) => this.lute(n, w, 0.42)]);
      }
      at += len;
    }
    t.chords.split(' ').forEach((name2, bar) => {
      const c = CHORDS[name2], b = (bar * t.bar + t.pickup) * e;
      if (t.calm) [0, 1, 2, 3, 2, 1].forEach((i, k) => list.push([b + k * e, (w) => this.lute(c[i], w, k ? 0.2 : 0.34)]));
      else {
        list.push([b, (w) => { this.lute(c[0], w, 0.36); this.drum(w, true, 0.34); }]);
        list.push([b + 2 * e, (w) => this.drum(w, false, 0.07)]);
        list.push([b + 3 * e, (w) => { for (const i of [1, 2, 3]) this.lute(c[i], w + i * 0.008, 0.17); this.drum(w, false, 0.14); }]);
        list.push([b + 5 * e, (w) => this.drum(w, false, 0.07)]);
      }
      if (bar % 2 === 0) list.push([b, (w) => this.drone(t.calm ? -12 + (c[0] + 12) % 12 : c[0], w, t.bar * e * 1.02, 0.045)]);
    });
    list.sort((p, q) => p[0] - q[0]);
    return { list, length: at * e };
  }
}

// Plays through the evening, choosing calm tunes for planning and dances for trading.
export class Music {
  constructor(ctx, mood) {
    this.band = new Band(ctx);
    Object.assign(this, { ctx, mood, turn: 0, on: true });
    this.next();
    this.timer = setInterval(() => this.feed(), 120);
  }
  next() {
    const lively = this.mood() === 'lively', list = lively ? LIVELY : CALM;
    this.name = list[(this.turn >> 1) % 2]; // each tune twice
    this.playing = this.band.score(this.name, this.turn++);
    this.start = Math.max(this.ctx.currentTime + 0.15, this.end ?? 0);
    this.end = this.start + this.playing.length + (lively ? 0 : 0.8);
    this.i = 0;
  }
  feed() {
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, { list } = this.playing;
    for (; this.i < list.length && this.start + list[this.i][0] < now + 0.5; this.i++) {
      const at = this.start + list[this.i][0];
      if (at > now - 0.05) list[this.i][1](Math.max(at, now)); // skip what a sleeping tab missed
    }
    if (this.i >= list.length && now > this.end - 0.5) this.next();
  }
  setOn(on) {
    this.on = on;
    this.band.master.gain.setTargetAtTime(on ? LOUD : 0, this.ctx.currentTime, 0.15);
  }
}
