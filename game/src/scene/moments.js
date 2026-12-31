// ClubScene methods: club moments (December 2026, the owner's pick): every
// few minutes something happens that needs a quick choice: the power goes
// out, a guest wants to propose, a health inspector is in, a rival club is
// after the DJ, a crew wants to skip the line, a delivery came with too much.
// A card at the top (#momentBox) tells it, with a timer and two choices, and
// it shows in the room too; then the card says how it went. Left alone, a
// moment sorts itself out, a little worse than a good choice.
// Money goes by the takings of a minute at the club's level (momentCash()),
// so choices weigh the same at level 5 and 50.
// Settings: MOMENTS in config.js. Saved: how often each came (`moments`),
// so ones not seen yet come first.
// Mixed into ClubScene (see ClubScene.js); `this` is the scene.
import { CHARACTER_DISPLAY_HEIGHT, MOMENTS, TEST_MODE, WALL_HEIGHT } from '../config.js';
import { Music } from '../music.js';
import { SFX } from '../sfx.js';
import { formatMoney } from '../util.js';

const first = (p) => (p.name || 'A guest').split(' ')[0];

// Each moment:
//   when(s)   can it happen now? (default yes)
//   start(s)  sets it going in the room; returns what the card needs later (`m`)
//   text(s, m), choices(s, m): [{ label, cost }] (cost in minutes of takings)
//   pick(s, m, i, luck)  what choice i does (luck 0-1); i = -1 when left alone.
//       Returns { good, title, text, cash, xp, pop, mood, react } (cash in
//       minutes of takings, the rest as is), applied by finishMoment().
//   end(s, m) tidies up the room
export const MOMENT_LIST = {
  blackout: {
    emoji: '🔌', title: 'The power is out!',
    when: (s) => s.momentGuests().length >= 3,
    start: (s) => { s.startBlackout(); return {}; },
    text: () => 'Everything just went dark, music and all. The crowd is looking at you.',
    choices: () => [{ label: 'Call an electrician', cost: 0.8 }, { label: 'Light some candles' }],
    pick: (s, m, i, luck) => {
      if (i === 0) return { good: true, title: 'Let there be light!', text: 'Fixed in seconds. The whole room cheers.', xp: 1, pop: 6, mood: 8, react: 'excited' };
      if (i === 1) {
        m.keep = true; // stays dark for a while, by candlelight
        s.lightCandles();
        if (luck < 0.5) return { good: true, title: 'Candlelight night', text: 'It turned out magical. People will talk about this one.', xp: 1.2, pop: 10, mood: 12, react: 'hearts' };
        return { good: false, title: 'A bit too quiet', text: 'Pretty, but some guests came for the music.', xp: 0.4, pop: -4, mood: -8 };
      }
      return { good: false, title: 'The lights came back', text: 'Nobody did anything, and the crowd noticed.', pop: -4, mood: -8, react: 'mad' };
    },
    end: (s, m) => { if (!m.keep) s.endBlackout(); },
  },
  proposal: {
    emoji: '💍', title: 'A big question',
    when: (s) => !!s.closePair(),
    start: (s) => {
      const [a, b] = s.closePair();
      for (const p of [a, b]) p.despawnAt = Math.max(p.despawnAt || 0, s.time.now + 90000);
      s.markMoment(a, '💍');
      return { a, b, who: a };
    },
    text: (s, m) => `${first(m.a)} wants to propose to ${first(m.b)}, right here, tonight. Can you help?`,
    choices: () => [{ label: 'Champagne for all', cost: 0.6 }, { label: 'Just a spotlight' }],
    pick: (s, m, i, luck) => {
      if (i === 0 || (i === 1 && luck < 0.7)) {
        s.showBigPopup('They said yes!', `${first(m.a)} & ${first(m.b)}`, 'celeb', 2400);
        for (const p of [m.a, m.b]) { p.reactingUntil = 0; s.cheerPatron(p, 40); }
        return i === 0
          ? { good: true, title: 'They said yes!', text: 'Champagne all round, and not a dry eye in the club.', xp: 1.5, pop: 12, mood: 14, react: 'hearts' }
          : { good: true, title: 'They said yes!', text: 'One spotlight was all it took.', xp: 1, pop: 7, mood: 7, react: 'hearts' };
      }
      if (i === 1) return { good: false, title: '"Can we talk outside?"', text: `The spotlight was a bit much for ${first(m.b)}. They're still together, though.`, xp: 0.4 };
      return { good: false, title: 'Maybe another night', text: `${first(m.a)} lost their nerve. The ring went back in the pocket.`, mood: -1 };
    },
  },
  inspector: {
    emoji: '📋', title: 'Health inspector!',
    when: (s) => s.momentGuests().length >= 2,
    start: (s) => {
      const who = s.momentGuests()[0];
      who.despawnAt = Math.max(who.despawnAt || 0, s.time.now + 90000);
      s.markMoment(who, '📋');
      return { who, need: s.levelInfo().level < 10 ? 2 : 3 };
    },
    text: (s, m) => `${first(m.who)} isn't just a guest: they're the inspector! They want a ${m.need}-star club and bars at least a third full.`,
    choices: () => [{ label: 'Show them round' }, { label: 'Quick clean-up first', cost: 0.5 }],
    pick: (s, m, i) => {
      const stars = (s.clubRating() ?? 0) >= m.need;
      const stocked = s.drinkStockLeft() >= s.maxDrinkStock() / 3;
      if (i === 1) return { good: true, title: 'Passed!', text: 'Spotless. The inspector even stayed for a drink.', xp: 1, pop: 6 };
      if (stars && stocked) return { good: true, title: 'Passed with honours!', text: 'They loved it, and the city sent a prize for well-run clubs.', cash: 1.2, xp: 1.2, pop: i === 0 ? 8 : 4 };
      const why = [stars ? '' : `the club has ${s.clubRating() ?? 0} stars`, stocked ? '' : 'the bars are nearly empty'].filter(Boolean).join(' and ');
      return { good: false, title: 'Not good enough', text: `They wrote you a fine: ${why}.`, cash: -0.8, pop: -4 };
    },
  },
  poach: {
    emoji: '🎧', title: 'Hands off our DJ!',
    when: (s) => !!s.clubBooth()?.staff && s.momentGuests().length >= 3,
    start: (s) => { s.staffSay(s.clubBooth().staff, 'Another club wants me...', 7000); return {}; },
    text: (s) => `A rival club just offered your DJ a job. ${(s.clubVibe() ?? 0) >= MOMENTS.crowdVibe ? 'Your crowd is in a great mood tonight.' : "Your crowd isn't at its happiest right now."}`,
    choices: () => [{ label: 'Give a pay rise', cost: 1 }, { label: 'Let the crowd decide' }],
    pick: (s, m, i) => {
      const dj = s.clubBooth()?.staff;
      const say = (t) => dj && s.staffSay(dj, t, 5000);
      if (i === 0) { s.setDjSpirit('fired'); say('This one goes out to the boss!'); return { good: true, title: 'The DJ stays!', text: 'And plays the set of their life. Dancing is extra fun for a while.', xp: 1, mood: 5, react: 'note' }; }
      if (i === 1 && (s.clubVibe() ?? 0) >= MOMENTS.crowdVibe) { s.setDjSpirit('fired'); say('How could I leave you all?'); return { good: true, title: '"Stay! Stay! Stay!"', text: 'The whole club chanted, and the DJ is on fire now.', xp: 1.2, pop: 7, mood: 6, react: 'excited' }; }
      s.setDjSpirit('sulking');
      say('Sure... whatever.');
      return { good: false, title: i === 1 ? 'An awkward silence' : 'Left hanging', text: 'The DJ is staying, but sulking. Dancing is less fun for a while.', xp: 0.2 };
    },
  },
  crew: {
    emoji: '🎈', title: 'Birthday crew outside',
    start: () => ({}),
    text: () => `${MOMENTS.crewSize} friends on a birthday night out want to skip the line. They'll pay for it.`,
    choices: (s) => [{ label: `Let them in (+${formatMoney(s.momentCash(0.9))})` }, { label: 'Back of the line' }],
    pick: (s, m, i, luck) => {
      if (i === 0) { s.letCrewIn(); return { good: true, title: 'Happy birthday!', text: 'The crew is coming in ready to party. The line outside is grumbling.', cash: 0.9, xp: 0.6, pop: -3 }; }
      if (i === 1 && luck < 0.6) {
        for (let k = 0; k < MOMENTS.crewSize; k++) s.time.delayedCall(k * 500, () => s.streetArrival(false, { crew: true }));
        return { good: true, title: 'Fair is fair', text: 'They joined the line, and everyone waiting liked that.', xp: 0.8, pop: 6 };
      }
      return { good: false, title: 'They went elsewhere', text: i === 1 ? 'No hard feelings. The line respects you for it.' : 'They got tired of waiting for an answer.', pop: i === 1 ? 3 : -2 };
    },
  },
  delivery: {
    emoji: '📦', title: 'Too many drinks',
    when: (s) => s.hireableRecords().some((r) => r.staff) && s.drinkStockLeft() <= s.maxDrinkStock() * 0.8,
    start: () => ({}),
    text: () => 'The driver dropped off a whole extra load by mistake. Nobody has noticed yet.',
    choices: () => [{ label: 'Keep it quiet' }, { label: 'Give it back' }],
    pick: (s, m, i, luck) => {
      if (i === 0) {
        s.addDrinkStock(1);
        if (luck < 0.6) return { good: true, title: 'Finders keepers', text: 'Your bars are full, and nobody ever called.' };
        return { good: false, title: 'They came back', text: 'Your bars are full, but you got the bill, and word got round.', cash: -0.9, pop: -6 };
      }
      if (i === 1) { s.addDrinkStock(0.35); return { good: true, title: 'Honest club', text: 'The driver was so relieved they left you a few crates as a thank-you.', xp: 1, pop: 7 }; }
      return { good: false, title: 'Picked up again', text: 'The driver spotted the mistake and took it back.' };
    },
  },
};

export class MomentsMixin {
  setupMoments() {
    this.moments = this.moments || {};
    this.moment = null;
    this.nextMomentAt = this.time.now + this.momentGap(MOMENTS.firstMs);
    document.getElementById('momentDone')?.addEventListener('click', () => { SFX.unlock(); this.closeMoment(); });
    this.time.addEvent({ delay: MOMENTS.tickMs, loop: true, callback: () => this.tickMoments(MOMENTS.tickMs) });
  }

  momentGap([lo, hi]) {
    return (lo + Math.random() * (hi - lo)) * (TEST_MODE ? MOMENTS.testHurry : 1); // they come quicker on the test link
  }

  // `minutes` of takings at this level, to a round number.
  momentCash(minutes) {
    const raw = Math.max(MOMENTS.minCash, MOMENTS.cashBase * this.levelInfo().level ** MOMENTS.cashPower) * Math.abs(minutes);
    const step = raw < 100 ? 5 : raw < 1000 ? 10 : 50;
    return Math.max(5, Math.round(raw / step) * step);
  }

  // Ordinary guests settled in the club, in a random order.
  momentGuests() {
    return (this.patrons || []).filter((p) => !p.gone && !p.leaving && !p.entering && !p.celeb && !p.troublemaker && !p.arguing)
      .map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  }

  // Two guests near each other, or null.
  closePair() {
    const all = this.momentGuests();
    let best = null;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i].gx - all[j].gx, all[i].gy - all[j].gy);
        if (d <= MOMENTS.pairWithin && (!best || d < best.d)) best = { d, pair: [all[i], all[j]] };
      }
    }
    return best && best.pair;
  }

  // Something else has the player's attention: a dialog, building, the guide.
  momentsBusy() {
    return !!document.querySelector('.overlay.open') || this.editingClub();
  }

  tickMoments(dt) {
    this.tickCrew();
    const m = this.moment;
    const busy = this.momentsBusy();
    document.getElementById('momentBox')?.classList.toggle('away', busy);
    if (m) {
      if (busy) return; // the clock waits for them
      m.left -= dt;
      this.showMomentClock();
      if (m.left > 0) return;
      if (m.done) this.closeMoment();
      else this.chooseMoment(-1);
      return;
    }
    if (this.time.now >= this.nextMomentAt) this.maybeStartMoment(busy);
  }

  maybeStartMoment(busy) {
    if (busy || this.levelInfo().level < MOMENTS.fromLevel || !this.tutorial?.done || this.hint || this.argument || this.partyPhase === 'countdown') return;
    const can = Object.keys(MOMENT_LIST).filter((k) => k !== this.lastMoment && (!MOMENT_LIST[k].when || MOMENT_LIST[k].when(this)));
    if (!can.length) { this.nextMomentAt = this.time.now + 15000; return; }
    // The ones seen least first.
    const least = Math.min(...can.map((k) => this.moments[k] || 0));
    const pool = can.filter((k) => (this.moments[k] || 0) === least);
    this.startMoment(pool[Math.floor(Math.random() * pool.length)]);
  }

  startMoment(key) {
    const def = MOMENT_LIST[key];
    if (!def || this.moment) return false;
    if (this.candleTimer) this.endBlackout();
    this.moment = { key, left: MOMENTS.chooseMs, total: MOMENTS.chooseMs, done: false, data: {} };
    this.moment.data = def.start(this);
    this.moments[key] = (this.moments[key] || 0) + 1;
    this.lastMoment = key;
    SFX.partyHorn();
    this.renderMoment();
    return true;
  }

  // Draws the card: the story and its choices, or how it went.
  renderMoment(result) {
    const box = document.getElementById('momentBox');
    const m = this.moment;
    if (!box || !m) return;
    const def = MOMENT_LIST[m.key];
    const set = (id, text) => { document.getElementById(id).textContent = text; };
    set('momentEmoji', def.emoji);
    set('momentTitle', result ? result.title : def.title);
    set('momentText', result ? result.text : def.text(this, m.data));
    box.classList.toggle('good', !!result && result.good);
    box.classList.toggle('bad', !!result && !result.good);
    const gains = document.getElementById('momentGains');
    gains.innerHTML = '';
    for (const [text, up] of result ? result.gains : []) {
      const chip = document.createElement('span');
      chip.className = up ? 'up' : 'down';
      chip.textContent = text;
      gains.appendChild(chip);
    }
    const row = document.getElementById('momentChoices');
    row.innerHTML = '';
    m.buttons = [];
    if (!result) {
      def.choices(this, m.data).forEach((c, i) => {
        const cost = c.cost ? this.momentCash(c.cost) : 0;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'momentChoice';
        const label = document.createElement('span');
        label.textContent = c.label;
        const price = document.createElement('span');
        price.className = 'momentPrice';
        price.textContent = cost ? formatMoney(cost) : 'Free';
        b.append(label, price);
        b.addEventListener('click', () => { SFX.unlock(); this.chooseMoment(i); });
        row.appendChild(b);
        m.buttons.push({ b, cost });
      });
    }
    document.getElementById('momentDone').style.display = result ? '' : 'none';
    this.showMomentClock();
    box.classList.add('open');
  }

  showMomentClock() {
    const m = this.moment;
    const fill = document.getElementById('momentFill');
    if (fill && m) fill.style.transform = `scaleX(${Math.max(0, m.left / m.total).toFixed(3)})`;
    for (const { b, cost } of (m && m.buttons) || []) b.disabled = this.cash < cost;
    // Clear of the party's banner, which sits in the same place.
    document.getElementById('momentBox')?.classList.toggle('underBanner', !!this.party);
  }

  // Choice i was clicked (-1: the time ran out).
  chooseMoment(i, luck = Math.random()) {
    const m = this.moment;
    if (!m || m.done) return false;
    const def = MOMENT_LIST[m.key];
    const choice = i >= 0 ? def.choices(this, m.data)[i] : null;
    const cost = choice && choice.cost ? this.momentCash(choice.cost) : 0;
    if (cost > this.cash) { SFX.denied(); return false; }
    if (cost) { this.cash -= cost; this.noteIncome('moments', -cost); }
    const r = def.pick(this, m.data, i, luck);
    if (def.end) def.end(this, m.data);
    this.clearMomentMark();
    const gains = [];
    if (cost) gains.push([`-${formatMoney(cost)}`, false]);
    if (r.cash) {
      let amount = this.momentCash(r.cash);
      if (r.cash < 0) amount = Math.min(amount, Math.floor(this.cash)); // a fine never takes more than there is
      const signed = r.cash < 0 ? -amount : amount;
      this.cash += signed;
      this.noteIncome('moments', signed);
      if (amount) gains.push([`${signed < 0 ? '-' : '+'}${formatMoney(amount)}`, signed > 0]);
    }
    if (r.xp) {
      const xp = Math.round(r.xp * (MOMENTS.xpBase + MOMENTS.xpPerLevel * this.levelInfo().level));
      this.fans += xp;
      gains.push([`+${xp} XP`, true]);
    }
    if (r.pop) {
      this.addPopularity(r.pop);
      gains.push([`${r.pop > 0 ? '+' : ''}${r.pop} Popular`, r.pop > 0]);
    }
    if (r.mood || r.react) {
      for (const p of this.patrons) {
        if (p.gone || p.leaving) continue;
        if (r.mood) p.mood = Math.max(0, Math.min(100, p.mood + r.mood));
        if (r.react) this.popReaction(p, r.react, Math.random() * 900);
      }
      if (r.mood) gains.push([r.mood > 0 ? 'Happier crowd' : 'Grumpier crowd', r.mood > 0]);
    }
    if (r.good) SFX.levelUp(); else SFX.denied();
    m.done = true;
    m.good = r.good;
    m.left = m.total = MOMENTS.resultMs;
    this.nextMomentAt = this.time.now + MOMENTS.resultMs + this.momentGap(MOMENTS.everyMs);
    this.renderMoment({ ...r, gains });
    this.updateUI();
    this.saveGame();
    return true;
  }

  closeMoment() {
    if (!this.moment || !this.moment.done) return;
    this.moment = null;
    document.getElementById('momentBox')?.classList.remove('open', 'good', 'bad');
  }

  // --- In the room --------------------------------------------------------------

  // A sign bobbing over the guest it's about.
  markMoment(patron, emoji) {
    this.clearMomentMark();
    const mark = this.add.text(0, 0, emoji, { fontSize: '24px' }).setOrigin(0.5, 1).setDepth(1e6);
    this.world.add(mark);
    const follow = () => {
      const c = patron.container;
      if (patron.gone || !c || !c.active) { mark.setVisible(false); return; }
      mark.setVisible(c.visible).setPosition(c.x, c.y - CHARACTER_DISPLAY_HEIGHT * 1.02 - 5 * Math.abs(Math.sin(this.time.now / 260)));
    };
    follow();
    this.events.on('update', follow);
    mark.once('destroy', () => this.events.off('update', follow));
    this.momentMark = mark;
  }

  clearMomentMark() {
    if (this.momentMark) this.momentMark.destroy();
    this.momentMark = null;
  }

  // The lights go out: the room falls dark over everyone, and the music stops.
  startBlackout() {
    this.endBlackout();
    const P = (gx, gy, h = 0) => { const [x, y] = this.gridPoint(gx, gy, h); return { x, y }; };
    const nx = this.gridW - 0.5, ny = this.gridH - 0.5;
    const dark = this.add.graphics().setDepth(8e5);
    dark.fillStyle(0x04030c, 1);
    dark.fillPoints([P(-0.5, ny), P(-0.5, ny, WALL_HEIGHT), P(-0.5, -0.5, WALL_HEIGHT), P(nx, -0.5, WALL_HEIGHT), P(nx, -0.5), P(nx, ny)], true);
    this.world.add(dark);
    this.blackout = { dark, glows: [] };
    // It flickers before it goes.
    dark.setAlpha(0);
    this.tweens.chain({ targets: dark, tweens: [{ alpha: 0.6, duration: 70 }, { alpha: 0.1, duration: 90 }, { alpha: MOMENTS.darkness, duration: 160 }] });
    Music.setCut(true);
  }

  // Little warm lights all over, for a while; then the power comes back.
  lightCandles() {
    const b = this.blackout;
    if (!b) return;
    this.tweens.killTweensOf(b.dark);
    this.tweens.add({ targets: b.dark, alpha: MOMENTS.candleDarkness, duration: 900 });
    this.registerCandleTexture();
    for (let i = 0; i < MOMENTS.candles; i++) {
      const { sx, sy } = this.gridToScreen(Math.floor(Math.random() * this.gridW), Math.floor(Math.random() * this.gridH));
      const glow = this.add.image(sx, sy - 14, 'candleGlow').setBlendMode('ADD').setDepth(8.1e5).setAlpha(0);
      this.world.add(glow);
      this.tweens.add({ targets: glow, alpha: 0.9, duration: 500, delay: i * 60,
        onComplete: () => { if (glow.active) this.tweens.add({ targets: glow, alpha: 0.6, scale: 0.92, duration: 260 + Math.random() * 300, yoyo: true, repeat: -1 }); } });
      b.glows.push(glow);
    }
    this.candleTimer = this.time.delayedCall(MOMENTS.candleMs, () => { this.endBlackout(); this.showToast('💡 The power is back!'); });
  }

  registerCandleTexture() {
    if (this.textures.exists('candleGlow')) return;
    const t = this.textures.createCanvas('candleGlow', 120, 120);
    const g = t.getContext();
    const halo = g.createRadialGradient(60, 60, 0, 60, 60, 60);
    halo.addColorStop(0, 'rgba(255, 214, 140, 0.85)');
    halo.addColorStop(0.18, 'rgba(255, 160, 60, 0.4)');
    halo.addColorStop(1, 'rgba(255, 110, 20, 0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 120, 120);
    g.fillStyle = '#fff6d8';
    g.beginPath();
    g.ellipse(60, 58, 2.2, 5, 0, 0, Math.PI * 2);
    g.fill();
    t.refresh();
  }

  endBlackout() {
    if (this.candleTimer) this.candleTimer.remove();
    this.candleTimer = null;
    const b = this.blackout;
    if (!b) return;
    this.blackout = null;
    for (const o of [b.dark, ...b.glows]) {
      this.tweens.killTweensOf(o);
      this.tweens.add({ targets: o, alpha: 0, duration: 300, onComplete: () => o.destroy() });
    }
    Music.setCut(false);
  }

  // The DJ is on fire or sulking for a while: dancing is more or less fun
  // (see mood.js). The club's rating doesn't change.
  setDjSpirit(kind) {
    this.djSpirit = { kind, until: this.time.now + MOMENTS.spirit[kind].ms };
  }

  djSpiritFactor() {
    const d = this.djSpirit;
    return d && this.time.now < d.until ? MOMENTS.spirit[d.kind].fun : 1;
  }

  // The birthday crew walks in one by one, even when the club is full.
  letCrewIn() {
    this.crewLeft = MOMENTS.crewSize;
    this.crewUntil = this.time.now + MOMENTS.crewRoomMs;
  }

  // Room for the crew on top of the usual guests (see patronCapacity()).
  crewRoom() {
    return this.crewUntil && this.time.now < this.crewUntil ? MOMENTS.crewSize : 0;
  }

  tickCrew() {
    if (!this.crewLeft) return;
    if (!this.crewRoom()) { this.crewLeft = 0; return; }
    const before = this.patrons.length;
    this.trySpawnPatron(undefined, { crew: true });
    if (this.patrons.length === before) return; // the doorway is taken: next time
    this.crewLeft -= 1;
    const p = this.patrons[this.patrons.length - 1];
    p.mood = MOMENTS.crewMood;
    this.popReaction(p, 'excited', 500);
  }

  // Free drinks for the bars: `share` of what they hold.
  addDrinkStock(share) {
    this.drinkStock = Math.min(this.maxDrinkStock(), Math.round(this.drinkStockLeft() + this.maxDrinkStock() * share));
    this.renderMeter?.();
    SFX.clink();
  }
}
