// Club life: things that just happen in the room now and then, with nothing
// to click or choose (the owner's ask: sit back and watch). A proposal, a
// dance circle, a birthday cake, the power going out, a conga line, two
// strangers falling for each other. LIFE_SCENES lists them, LIFE in config.js
// has the settings. The guests in one are its cast: while `patron.inScene` is
// set the ordinary guest code leaves them alone (tickPatrons(),
// movePatronRandomly()) and the scene walks and poses them; endScene() gives
// everyone back. Who they were about is remembered (regulars.js).
// Mixed into ClubScene (see ClubScene.js); `this` is the scene.
import { patronMetaOf } from '../assets.js';
import Phaser from 'phaser';
import { CHARACTER_DISPLAY_HEIGHT, LIFE, REGULARS, TEST_MODE, WALL_HEIGHT } from '../config.js';
import { Music } from '../music.js';
import { SFX } from '../sfx.js';
import { randRange } from '../util.js';

const first = (name) => String(name || 'Someone').split(' ')[0];
const CONFETTI = [0xff3dd2, 0x3de0ff, 0xffe14a, 0x7dff5a, 0xffffff];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

// key: { weight, ready(scene): what start() needs, or null when it can't
// happen right now, start(scene, sc, that) }.
export const LIFE_SCENES = {
  spark: { weight: 0.8, ready: (s) => s.sparkPair(), start: (s, sc, pair) => s.playSpark(sc, pair) },
  proposal: { weight: 1, ready: (s) => s.proposalPair(), start: (s, sc, pair) => s.playProposal(sc, pair) },
  circle: { weight: 1.2, ready: (s) => s.circleStage(), start: (s, sc, that) => s.playCircle(sc, that) },
  birthday: { weight: 0.8, ready: (s) => s.birthdayGuest(), start: (s, sc, that) => s.playBirthday(sc, that) },
  blackout: { weight: 0.35, ready: (s) => (!s.party && s.lifeCrowd().length >= 5 ? true : null), start: (s, sc) => s.playBlackout(sc) },
  conga: { weight: 0.7, ready: (s) => s.congaRoute(), start: (s, sc, that) => s.playConga(sc, that) },
  sleeper: { weight: 0.8, ready: (s) => s.sleeperGuest(), start: (s, sc, who) => s.playSleeper(sc, who) }, // these two are in funnyScenes.js
  sneak: { weight: 0.6, ready: (s) => s.sneakPlan(), start: (s, sc, that) => s.playSneak(sc, that) },
};

export class ClubLifeMixin {
  setupClubLife() {
    this.lifeSeen = this.lifeSeen || {};
    this.lifeScene = null;
    this.nextLifeAt = this.time.now + this.lifeGap(LIFE.firstMs);
    this.makeLifeTextures();
    this.time.addEvent({ delay: LIFE.tickMs, loop: true, callback: () => this.tickClubLife() });
  }

  lifeGap([lo, hi]) {
    return randRange(lo, hi) * (TEST_MODE ? LIFE.testHurry : 1); // they come quicker on the test link
  }

  tickClubLife() {
    const sc = this.lifeScene;
    if (!sc) {
      if (this.time.now >= this.nextLifeAt) this.maybeStartLife();
      return;
    }
    for (const p of sc.cast) if (p.sceneGoal && !p.moving && !p.gone) this.sceneStep(p); // someone who was finishing a step, or got moved out of the way
    for (const w of [...sc.waits]) {
      if (this.time.now < w.until && w.who.some((p) => p.sceneGoal || p.moving)) continue;
      sc.waits.splice(sc.waits.indexOf(w), 1);
      w.fn();
    }
    if (this.lifeScene === sc && this.time.now > sc.latest) this.endScene(sc); // never longer than this, whatever went wrong
  }

  maybeStartLife() {
    if (!this.tutorial?.done || this.levelInfo().level < LIFE.fromLevel || this.argument || this.editingClub() || this.partyPhase === 'countdown'
      || document.querySelector('.overlay.open')) return;
    const can = Object.entries(LIFE_SCENES).filter(([k]) => k !== this.lastLife).map(([k, def]) => [k, def, def.ready(this)]).filter(([, , that]) => that);
    if (!can.length) { this.nextLifeAt = this.time.now + 8000; return; }
    // The ones seen least come first; a couple ready to get engaged can't wait.
    // (Each about as often as its weight says, whatever has come up so far.)
    const seen = ([k, def]) => (this.lifeSeen[k] || 0) / def.weight;
    const least = Math.min(...can.map(seen));
    const weights = can.map((c) => (c[1].weight * (c[2].eager || 1)) / (1 + 2 * (seen(c) - least)));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    const i = Math.max(0, weights.findIndex((w) => (r -= w) <= 0));
    this.startLife(can[i][0], can[i][2]);
  }

  // Starts a scene; `that` is what its ready() found.
  startLife(key, that = LIFE_SCENES[key].ready(this)) {
    if (this.lifeScene || !that) return false;
    const now = this.time.now;
    const sc = { key, cast: [], objects: [], waits: [], startedAt: now, latest: now + LIFE.longestMs };
    // Runs fn after ms, if the scene is still on.
    sc.at = (ms, fn) => this.time.delayedCall(ms, () => { if (this.lifeScene === sc) fn(); });
    sc.whenHere = (who, maxMs, fn) => sc.waits.push({ who, until: this.time.now + maxMs, fn });
    this.lifeScene = sc;
    this.lifeSeen[key] = (this.lifeSeen[key] || 0) + 1;
    this.lastLife = key;
    LIFE_SCENES[key].start(this, sc, that);
    return true;
  }

  // The scene is over: everyone goes on with their night.
  endScene(sc = this.lifeScene) {
    if (!sc || this.lifeScene !== sc) return;
    this.lifeScene = null;
    this.endBlackout();
    if (sc.guard) { sc.guard.target = null; sc.guard.extra = false; } // the bouncer goes back to his post
    for (const p of [...sc.cast]) this.releaseFromScene(p, sc);
    const lights = sc.lights || [];
    this.lightsUp(sc);
    for (const o of sc.objects) if (!lights.includes(o)) { this.tweens.killTweensOf(o); if (o.active) o.destroy(); }
    this.nextLifeAt = this.time.now + this.lifeGap(LIFE.everyMs);
    this.fans += LIFE.xp + this.levelInfo().level;
    this.updateUI();
    this.saveGame();
  }

  // --- The cast -----------------------------------------------------------------

  // Someone on their feet with nothing pressing, who can be part of a scene.
  canJoinScene(p) {
    return !p.gone && !p.leaving && !p.entering && !p.inScene && !p.sitting && !p.queue && !p.arguing && !p.celeb && !p.troublemaker && p.container.active;
  }

  lifeCrowd() {
    return this.patrons.filter((p) => this.canJoinScene(p));
  }

  nearestCrowd(x, y, n, not = []) {
    const d = (p) => Math.abs(p.gx - x) + Math.abs(p.gy - y);
    return this.lifeCrowd().filter((p) => !not.includes(p)).sort((a, b) => d(a) - d(b)).slice(0, n);
  }

  castInScene(sc, p) {
    if (!this.canJoinScene(p)) return false;
    // No two people in a scene share a first name.
    const taken = (who) => sc.cast.some((q) => q !== who && first(q.name) === first(who.name)) || (who !== p && first(p.name) === first(who.name));
    for (const who of p.regular ? sc.cast.filter((q) => !q.regular) : [p]) for (let i = 0; i < 40 && taken(who); i++) who.name = this.guestName(who.container.patronCharacter);
    this.endChat(p);
    this.endDanceTogether(p);
    this.releaseSeat(p);
    p.inScene = sc;
    p.sceneFrom = this.time.now;
    p.activity = { kind: 'scene' };
    p.targetGx = p.gx; p.targetGy = p.gy;
    p.path = null;
    if (!p.moving) this.setPatronAnimation(p, 'idle');
    sc.cast.push(p);
    return true;
  }

  // Gives a guest back to their night, where they are.
  releaseFromScene(p, sc = this.lifeScene) {
    const now = this.time.now;
    if (sc) sc.cast = sc.cast.filter((q) => q !== p);
    if (!p.inScene) return;
    p.inScene = null;
    p.sceneGoal = null;
    if (p.gone || !p.container.active) return;
    this.unpose(p);
    const away = now - p.sceneFrom; // time in a scene doesn't count against their visit or thirst
    p.despawnAt += away;
    p.thirstyAt = Math.max(p.thirstyAt + away, now + 6000);
    p.lastTickAt = now;
    p.activity = null;
    p.targetGx = undefined;
    p.path = null;
    p.nextMoveAt = now + randRange(200, 1800);
    if (p.leaveAfterScene) { p.leaveAfterScene = false; this.startPatronDeparture(p); return; }
    if (!p.moving) this.setPatronAnimation(p, p.sitting ? 'sit' : 'idle');
  }

  // Back to standing: undoes hops, sways, kneeling and quick dancing.
  unpose(p) {
    const s = p.container.patronSprite;
    if (!s) return;
    this.tweens.killTweensOf(s);
    s.y = 0;
    s.angle = 0;
    s.setCrop();
    if (p.hatDown && p.container.partyCostume) p.container.partyCostume.y -= p.hatDown;
    p.hatDown = 0;
    s.anims.timeScale = 1;
  }

  // Walks a cast member (or the waiter) to a tile, round furniture but past
  // people, then calls done.
  sceneWalk(p, x, y, done, ms = LIFE.stepMs) {
    p.sceneGoal = { x, y, done, ms };
    if (!p.moving) this.sceneStep(p);
  }

  sceneStep(p) {
    const goal = p.sceneGoal;
    const path = goal && p.container.active && this.findPath(p.gx, p.gy, goal.x, goal.y);
    if (!goal || !path || !path.length) { // there, or as near as they can get
      p.sceneGoal = null;
      if (p.container.active) { p.container.patronAnimState = null; this.setPatronAnimation(p, 'idle'); }
      if (goal && goal.done) goal.done();
      return;
    }
    this.sceneHop(p, path[0], goal.ms, () => this.sceneStep(p));
  }

  // One step to a tile.
  sceneHop(p, [x, y], ms, done) {
    const from = p.gx + p.gy;
    const { sx, sy } = this.gridToScreen(x, y);
    p.moving = true;
    p.gx = x; p.gy = y;
    p.targetGx = x; p.targetGy = y;
    this.setPatronDepth(p, Math.max(from, x + y));
    this.faceToward(p, sx, sy);
    this.setPatronAnimation(p, 'walk');
    this.tweens.add({ targets: p.container, x: sx, y: sy, duration: ms, ease: 'Linear', onComplete: () => {
      p.moving = false;
      if (p.gone || !p.container.active) return;
      this.setPatronDepth(p, x + y);
      if (done && (p.inScene || p.extra)) done();
    } });
  }

  // Turns someone to face another (always showing their face when `front`),
  // in a clip.
  faceIn(p, x, y, clip = 'idle', front = false) {
    if (!p.container.active) return;
    this.faceToward(p, x, front ? Math.max(y, p.container.y) : y);
    p.container.patronAnimState = null;
    this.setPatronAnimation(p, clip);
  }

  // A few little jumps on the spot.
  hops(p, times = 2, height = 9, delay = 0) {
    const s = p.container.patronSprite;
    if (!s) return;
    this.tweens.killTweensOf(s);
    s.y = 0;
    this.tweens.add({ targets: s, y: -height, duration: 150, yoyo: true, repeat: times - 1, delay, ease: 'Quad.easeOut', onComplete: () => { s.y = 0; } });
  }

  // Down on one knee, in their own drawing if there is one (the `kneel` clip,
  // front view); otherwise the seated drawing, lowered to the floor, with
  // what would be under it left out. Gives where the open hands are.
  kneel(p) {
    const s = p.container.patronSprite;
    if (!s) return { x: 0, y: -27 };
    const hand = patronMetaOf(p.container.patronCharacter).kneelHand;
    p.container.patronAnimState = null;
    if (hand && this.anims.exists(this.patronAnimKey(p.container, 'kneel'))) {
      this.setPatronAnimation(p, 'kneel');
      s.y = -5; // sinks down onto the knee
      this.tweens.add({ targets: s, y: 0, duration: 260, ease: 'Bounce.easeOut' });
      const hat = p.container.partyCostume; // a party hat comes down with the head
      if (hat && !p.hatDown) { p.hatDown = LIFE.kneelHead; hat.y += p.hatDown; }
      return { x: hand[0] * s.scaleX * p.container.scaleX, y: hand[1] * s.scaleY * p.container.scaleY, drawn: true };
    }
    this.setPatronAnimation(p, 'sit');
    const down = LIFE.kneel;
    this.tweens.add({ targets: s, y: down, duration: 350, ease: 'Sine.easeOut' });
    s.setCrop(0, 0, s.width, s.height * s.originY - down / Math.abs(s.scaleY) + 4);
    return { x: 0, y: -27 };
  }

  sceneSay(p, text, ms = 2200) {
    if (p.container.active && p.container.visible) this.staffSay(p, text, ms); // the bartenders' speech bubble (guests.js)
  }

  djSays(text) {
    const booth = this.clubBooth();
    if (booth && booth.staff) this.staffSay(booth.staff, text, 3500);
  }

  // --- Where ----------------------------------------------------------------------

  // An open patch of floor for a scene: { x, y } with { x + 1, y - 1 } beside
  // it on screen; `ring`, places to watch from in an arc round the sides and
  // back (never in front, where people would hide it); `clear`, the tiles to
  // keep empty meanwhile (part of keepOffTiles()). The dance floor if it can.
  findStage(need = 5, near = null, spots = LIFE.ringSpots) {
    const reach = this.doorReach();
    const off = this.keepOffTiles();
    const open = (x, y) => reach.has(`${x},${y}`) && !off.has(`${x},${y}`);
    let best = null;
    for (let x = 1; x < this.gridW - 1; x++) {
      for (let y = 1; y < this.gridH - 1; y++) {
        if (!open(x, y) || !open(x + 1, y - 1)) continue;
        const ring = [];
        for (let i = 0; i < spots; i++) {
          const a = Math.PI * (0.92 + (1.16 * i) / (spots - 1)); // from the left, round the back, to the right
          const [tx, ty] = this.stageTile(x, y, Math.cos(a) * LIFE.ringX, Math.sin(a) * LIFE.ringY);
          if (open(tx, ty) && !ring.some((r) => r.x === tx && r.y === ty)) ring.push({ x: tx, y: ty });
        }
        if (ring.length < need) continue;
        let score = ring.length + (this.isDanceFloorTile(x, y) ? 6 : 0);
        for (const [ax, ay] of [[1, 1], [2, 2], [2, 1], [1, 2], [2, 0], [0, 2], [3, 2], [2, 3], [3, 1]]) if (this.isBlockingProp(x + ax, y + ay)) score -= 2; // furniture in front hides it
        score -= 0.35 * (Math.abs(x - this.gridW * 0.48) + Math.abs(y - this.gridH * 0.48)); // toward the middle of the room
        if (near) score -= 0.12 * (Math.abs(near.gx - x) + Math.abs(near.gy - y));
        if (!best || score > best.score) best = { x, y, score, ring };
      }
    }
    if (!best) return null;
    const mid = this.stageCentre(best);
    best.clear = new Set();
    for (let x = 0; x < this.gridW; x++) {
      for (let y = 0; y < this.gridH; y++) {
        const { sx, sy } = this.gridToScreen(x, y);
        if (Math.abs(sx - mid.x) < LIFE.ringX * 0.85 && sy > mid.y - LIFE.ringY * 0.85 && sy < mid.y + CHARACTER_DISPLAY_HEIGHT) best.clear.add(`${x},${y}`);
      }
    }
    return best;
  }

  // The tile (dx, dy) screen px from the middle of a stage.
  stageTile(x, y, dx, dy) {
    const o = this.gridToScreen(0, 0), u = this.gridToScreen(1, 0);
    const across = dx / (u.sx - o.sx), down = dy / (u.sy - o.sy);
    return [Math.round(x + 0.5 + (across + down) / 2), Math.round(y - 0.5 + (down - across) / 2)];
  }

  stageCentre(stage) {
    const a = this.gridToScreen(stage.x, stage.y), b = this.gridToScreen(stage.x + 1, stage.y - 1);
    return { x: (a.sx + b.sx) / 2, y: a.sy };
  }

  // Sets the stage: up to n people near it gather round to watch, anyone
  // else on it moves along, the room dims and a spotlight comes up on it.
  gatherRound(sc, stage, n, not) {
    const mid = this.stageCentre(stage);
    sc.clear = stage.clear;
    const on = (p) => stage.clear.has(`${p.gx},${p.gy}`);
    const near = this.nearestCrowd(stage.x, stage.y, 99, not);
    const ringers = [...near.filter(on), ...near.filter((p) => !on(p))].slice(0, Math.min(n, stage.ring.length)).filter((p) => this.castInScene(sc, p));
    // The arc fills evenly, and everyone takes the free place nearest them.
    const spots = ringers.map((_, i) => stage.ring[Math.round((i * (stage.ring.length - 1)) / Math.max(1, ringers.length - 1))]);
    for (const p of ringers) {
      spots.sort((a, b) => (Math.abs(a.x - p.gx) + Math.abs(a.y - p.gy)) - (Math.abs(b.x - p.gx) + Math.abs(b.y - p.gy)));
      const spot = spots.shift();
      this.sceneWalk(p, spot.x, spot.y, () => this.faceIn(p, mid.x, mid.y, 'idle', true));
    }
    for (const p of near) {
      if (p.inScene || !on(p)) continue;
      this.endChat(p);
      p.activity = null;
      p.targetGx = undefined;
      p.path = null;
      p.nextMoveAt = this.time.now;
    }
    this.spotlight(sc, mid.x, mid.y);
    return ringers;
  }

  // Tiles a scene is using (part of keepOffTiles()): nobody else goes there.
  sceneTiles() {
    return (this.lifeScene && this.lifeScene.clear) || null;
  }

  // The room dims except round (x, y), and a soft light falls on it.
  spotlight(sc, x, y) {
    const P = (gx, gy, h = 0) => this.gridPoint(gx, gy, h);
    const nx = this.gridW - 0.5, ny = this.gridH - 0.5;
    const room = [P(-0.5, ny), P(-0.5, ny, WALL_HEIGHT), P(-0.5, -0.5, WALL_HEIGHT), P(nx, -0.5, WALL_HEIGHT), P(nx, -0.5), P(nx, ny)];
    const xs = room.map((p) => p[0]), ys = room.map((p) => p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.ceil(Math.max(...xs) - left), h = Math.ceil(Math.max(...ys) - top);
    const k = 0.5; // it's all soft: half size is plenty
    if (this.textures.exists('lifeDim')) this.textures.remove('lifeDim');
    const t = this.textures.createCanvas('lifeDim', Math.ceil(w * k), Math.ceil(h * k));
    const g = t.getContext();
    g.scale(k, k);
    g.translate(-left, -top);
    g.fillStyle = `rgba(6, 4, 20, ${LIFE.dim})`;
    g.beginPath();
    room.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.translate(x, y - CHARACTER_DISPLAY_HEIGHT * 0.45);
    g.scale(1, 0.72);
    const R = LIFE.ringX * 1.9;
    const hole = g.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hole;
    g.fillRect(-R, -R, R * 2, R * 2);
    t.refresh();
    const dim = this.lifeObject(sc, this.add.image(left, top, 'lifeDim').setOrigin(0).setScale(1 / k), 7e5);
    // A warm cone from above, and its pool on the floor.
    const beam = this.lifeObject(sc, this.add.image(x, y + 26, 'lifeBeam').setOrigin(0.5, 1).setBlendMode('ADD'), 7.1e5);
    sc.lights = [dim, beam];
    for (const [o, to] of [[dim, 1], [beam, 0.34]]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: to, duration: 900 }); }
  }

  // The lights come back up, just before the scene ends.
  lightsUp(sc) {
    for (const o of (sc && sc.lights) || []) { this.tweens.killTweensOf(o); this.tweens.add({ targets: o, alpha: 0, duration: 700, onComplete: () => o.destroy() }); }
    if (sc) sc.lights = null;
  }

  // --- Effects ----------------------------------------------------------------------

  // Something drawn for the scene, gone when it ends.
  lifeObject(sc, obj, depth = 9e5) {
    obj.setDepth(depth);
    this.world.add(obj);
    sc.objects.push(obj);
    return obj;
  }

  confettiAt(x, y, n = 16) {
    for (let i = 0; i < n; i++) {
      const bit = this.add.rectangle(x, y - CHARACTER_DISPLAY_HEIGHT * 0.8, 4, 7, CONFETTI[i % CONFETTI.length]).setDepth(9.2e5);
      this.world.add(bit);
      const tx = x + randRange(-75, 75);
      const top = y - CHARACTER_DISPLAY_HEIGHT * randRange(1.2, 2.1);
      this.tweens.chain({ targets: bit, onComplete: () => bit.destroy(), tweens: [
        { x: (x + tx) / 2, y: top, angle: randRange(0, 360), duration: randRange(250, 420), ease: 'Quad.easeOut' },
        { x: tx, y: y + randRange(-10, 16), angle: randRange(-540, 540), alpha: 0.2, duration: randRange(1200, 2200), ease: 'Sine.easeIn' },
      ] });
    }
  }

  heartsOver(p, n = 3) {
    for (let i = 0; i < n; i++) {
      this.time.delayedCall(i * 260, () => {
        const c = p.container;
        if (p.gone || !c.active || !c.visible) return;
        const h = this.add.image(c.x + randRange(-14, 14), c.y - CHARACTER_DISPLAY_HEIGHT * 0.95, 'lifeHeart').setScale(0).setDepth(9.2e5);
        this.world.add(h);
        const size = randRange(0.3, 0.5);
        this.tweens.add({ targets: h, scale: size, duration: 200, ease: 'Back.easeOut' });
        this.tweens.add({ targets: h, y: h.y - randRange(26, 44), x: h.x + randRange(-10, 10), alpha: 0, delay: 350, duration: 1200, ease: 'Sine.easeIn', onComplete: () => h.destroy() });
      });
    }
  }

  // Everyone within a few tiles is happy about it.
  cheerAround(at, within = 6, mood = LIFE.cheerMood) {
    for (const p of this.patrons) {
      if (p.gone || p.leaving || p === at || Math.abs(p.gx - at.gx) + Math.abs(p.gy - at.gy) > within) continue;
      p.mood = Math.min(100, p.mood + mood);
      p.fun = Math.min(100, p.fun + mood);
      this.popReaction(p, Math.random() < 0.6 ? 'excited' : 'happy', randRange(0, 900));
      if (p.inScene) this.hops(p, 3, 8, randRange(0, 400));
    }
  }

  makeLifeTextures() {
    const make = (key, w, h, draw) => {
      if (this.textures.exists(key)) return;
      const t = this.textures.createCanvas(key, w, h);
      draw(t.getContext());
      t.refresh();
    };
    const heart = (g, x, y, r) => {
      g.beginPath();
      g.moveTo(x, y + r * 0.95);
      g.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.85, y - r * 1.25, x, y - r * 0.35);
      g.bezierCurveTo(x + r * 0.85, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r * 0.95);
      g.closePath();
    };
    make('lifeHeart', 48, 48, (g) => {
      heart(g, 24, 25, 16);
      g.fillStyle = '#ff4f8a'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#5a0f33'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(16, 18, 4, 3, -0.7, 0, Math.PI * 2); g.fill();
    });
    // An open ring box: a gold band with a big stone standing in it.
    make('lifeRing', 72, 72, (g) => {
      g.lineWidth = 3; g.strokeStyle = '#2a1018'; g.lineJoin = 'round';
      g.fillStyle = '#8e1c3a'; g.beginPath(); g.roundRect(14, 6, 44, 28, 6); g.fill(); g.stroke();
      g.fillStyle = '#f3dfe4'; g.beginPath(); g.roundRect(20, 12, 32, 22, 4); g.fill();
      g.fillStyle = '#6d122b'; g.beginPath(); g.roundRect(12, 44, 48, 20, 6); g.fill(); g.stroke();
      g.lineWidth = 5; g.strokeStyle = '#ffcf4a'; g.beginPath(); g.arc(36, 40, 9, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#6d122b'; g.fillRect(16, 46, 40, 8);
      g.fillStyle = '#d9f6ff'; g.strokeStyle = '#3c7f99'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(28, 22); g.lineTo(44, 22); g.lineTo(48, 27); g.lineTo(36, 36); g.lineTo(24, 27); g.closePath(); g.fill(); g.stroke();
    });
    // A two-tier birthday cake on a plate, three candles.
    make('lifeCake', 112, 112, (g) => {
      g.lineWidth = 3; g.strokeStyle = '#3a1626'; g.lineJoin = 'round';
      const tier = (x, y, w, h, side, top) => {
        g.fillStyle = side; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + h); g.ellipse(x + w / 2, y + h, w / 2, 8, 0, Math.PI, 0, true); g.lineTo(x + w, y); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = top; g.beginPath(); g.ellipse(x + w / 2, y, w / 2, 8, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      };
      g.fillStyle = '#e9edf5'; g.beginPath(); g.ellipse(56, 96, 50, 12, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      tier(18, 68, 76, 24, '#ff8fc0', '#fff4e6');
      tier(32, 46, 48, 20, '#fff4e6', '#ffb3d5');
      g.fillStyle = '#fff4e6'; for (let x = 24; x <= 88; x += 13) { g.beginPath(); g.arc(x, 76 - Math.abs(x - 56) * 0.05, 5.5, 0, Math.PI * 2); g.fill(); }
      for (const [x, c] of [[42, '#3de0ff'], [56, '#ffe14a'], [70, '#7dff5a']]) { g.fillStyle = c; g.fillRect(x - 2.5, 26, 5, 20); g.lineWidth = 1.5; g.strokeRect(x - 2.5, 26, 5, 20); }
    });
    // A phone held up with its light on, seen from the front.
    make('lifeBeam', 240, 330, (g) => {
      const cone = g.createLinearGradient(0, 0, 0, 290);
      cone.addColorStop(0, 'rgba(255, 236, 190, 0)'); cone.addColorStop(0.35, 'rgba(255, 236, 190, 0.16)'); cone.addColorStop(1, 'rgba(255, 236, 190, 0.3)');
      g.filter = 'blur(7px)';
      g.fillStyle = cone; g.beginPath(); g.moveTo(104, 0); g.lineTo(136, 0); g.lineTo(222, 286); g.lineTo(18, 286); g.closePath(); g.fill();
      g.filter = 'none';
      g.translate(120, 288); g.scale(1, 0.36);
      const pool = g.createRadialGradient(0, 0, 0, 0, 0, 112);
      pool.addColorStop(0, 'rgba(255, 240, 205, 0.6)'); pool.addColorStop(1, 'rgba(255, 236, 190, 0)');
      g.fillStyle = pool; g.fillRect(-120, -120, 240, 240);
    });
    make('lifePhone', 128, 128, (g) => {
      const halo = g.createRadialGradient(64, 58, 0, 64, 58, 62);
      halo.addColorStop(0, 'rgba(235, 246, 255, 0.95)');
      halo.addColorStop(0.16, 'rgba(170, 215, 255, 0.5)');
      halo.addColorStop(1, 'rgba(120, 180, 255, 0)');
      g.fillStyle = halo; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 58, 5, 0, Math.PI * 2); g.fill();
    });
    make('lifeSpark', 64, 64, (g) => {
      const halo = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      halo.addColorStop(0, 'rgba(255, 244, 200, 1)'); halo.addColorStop(0.25, 'rgba(255, 200, 90, 0.6)'); halo.addColorStop(1, 'rgba(255, 160, 40, 0)');
      g.fillStyle = halo; g.fillRect(0, 0, 64, 64);
      g.strokeStyle = 'rgba(255, 246, 210, 0.95)'; g.lineWidth = 2;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 14 : 24; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); g.stroke(); }
    });
  }

  // --- Love at first sight ------------------------------------------------------

  // Two people who aren't with anyone; one the club knows, if there is one.
  sparkPair() {
    const couples = this.regulars.filter((r) => r.partner);
    if (couples.filter((r) => r.status !== 'married').length >= LIFE.maxCouples * 2 || couples.length >= this.regulars.length * 0.6 + 2) return null; // not everyone
    const free = shuffle(this.lifeCrowd().filter((p) => !this.regularOf(p)?.partner && p.mood >= 40));
    if (free.length < 2) return null;
    const a = free.find((p) => p.regular) || free[0];
    const same = (p) => (p.container.patronCharacter === a.container.patronCharacter ? 20 : 0); // two of the same drawing look odd
    const b = free.filter((p) => p !== a).sort((p, q) => same(p) - same(q) + (Math.abs(p.gx - a.gx) + Math.abs(p.gy - a.gy)) - (Math.abs(q.gx - a.gx) + Math.abs(q.gy - a.gy)))[0];
    const stage = this.findStage(0, b);
    return stage && { a, b, stage };
  }

  playSpark(sc, { a, b, stage }) {
    this.castInScene(sc, a);
    this.castInScene(sc, b);
    this.faceIn(a, b.container.x, b.container.y);
    this.faceIn(b, a.container.x, a.container.y);
    this.popReaction(a, 'hearts', 300, 1800);
    this.popReaction(b, 'wow', 900, 1200);
    sc.at(2200, () => {
      this.gatherRound(sc, stage, 0, [a, b]);
      this.sceneWalk(a, stage.x, stage.y);
      this.sceneWalk(b, stage.x + 1, stage.y - 1);
      sc.whenHere([a, b], 15000, () => {
        const look = (clip) => { this.faceIn(a, b.container.x, b.container.y, clip, true); this.faceIn(b, a.container.x, a.container.y, clip, true); };
        look('idle');
        const hi = [['Hi. I\'m ' + first(a.name) + '.', first(b.name) + '. Hi!'], ['Come here often?', 'I do now!'], ['I love this song!', 'Me too!!']][Math.floor(Math.random() * 3)];
        this.sceneSay(a, hi[0]);
        sc.at(2300, () => this.sceneSay(b, hi[1]));
        sc.at(4300, () => { this.heartsOver(b, 2); this.sceneSay(a, 'Dance?', 1500); });
        sc.at(6000, () => { look('dance'); this.heartsOver(a, 2); });
        sc.at(9500, () => { this.heartsOver(a, 2); this.heartsOver(b, 2); });
        sc.at(13500, () => {
          look('idle');
          const ra = this.makeRegular(a), rb = this.makeRegular(b);
          const known = ra && rb;
          if (Math.random() < LIFE.sparkChance) {
            this.heartsOver(a, 4); this.heartsOver(b, 4);
            if (known) {
              this.makeCouple(ra, rb);
              this.tellStory(ra, `Met ${first(rb.name)} here`);
              this.tellStory(rb, `Met ${first(ra.name)} here`);
              this.noteDiary(`💕 ${first(ra.name)} and ${first(rb.name)} met on your floor`);
            }
            a.mood = b.mood = 100;
            a.despawnAt = b.despawnAt = Math.max(a.despawnAt, b.despawnAt); // home together
            this.showToast(`💕 ${first(a.name)} and ${first(b.name)} just met. Looks like something's starting!`, 5000);
          } else {
            this.sceneSay(b, 'Let\'s be friends!');
            this.popReaction(a, 'happy', 1500);
            if (known) this.makeFriends(ra, rb);
          }
          sc.at(2600, () => this.endScene(sc));
        });
      });
    });
  }

  // --- The proposal -----------------------------------------------------------------

  // A couple who have had a few nights here; once in a while, two people the
  // club doesn't know yet.
  proposalPair() {
    const crowd = this.lifeCrowd();
    let pair = null;
    let eager = 1;
    for (const p of crowd) {
      const r = this.regularOf(p);
      const q = r && r.status === 'dating' && r.together >= REGULARS.nightsToPropose && crowd.find((x) => x.regular === r.partner);
      if (q) { pair = shuffle([p, q]); eager = 8; break; }
    }
    if (!pair) {
      if (this.regulars.some((r) => r.status === 'dating') || crowd.length < 6) return null; // wait for the couple you know
      const free = shuffle(crowd.filter((p) => !p.regular));
      pair = [free[0], free[0] && free.find((p) => p.container.patronCharacter !== free[0].container.patronCharacter)];
      if (!pair[0] || !pair[1]) return null;
      eager = 0.35;
    }
    // Whoever is drawn on one knee asks, until every look is.
    const drawn = (p) => !!patronMetaOf(p.container.patronCharacter).kneelHand;
    if (drawn(pair[1]) && !drawn(pair[0])) pair.reverse();
    const stage = this.findStage(4, pair[0]);
    return stage && { a: pair[0], b: pair[1], stage, eager };
  }

  playProposal(sc, { a, b, stage }) {
    this.castInScene(sc, a);
    this.castInScene(sc, b);
    const ring = this.gatherRound(sc, stage, 9, [a, b]);
    const mid = this.stageCentre(stage);
    this.sceneWalk(a, stage.x, stage.y);
    this.sceneWalk(b, stage.x + 1, stage.y - 1);
    const facing = () => { this.faceIn(a, b.container.x, b.container.y, 'idle', true); this.faceIn(b, a.container.x, a.container.y, 'idle', true); };
    sc.whenHere([a, b], 15000, () => {
      facing();
      this.sceneSay(a, `${first(b.name)}...`, 1800);
      this.popReaction(a, 'hearts', 300, 1400);
      sc.at(2200, () => {
        const hands = this.kneel(a);
        const at = { x: hands.drawn ? a.container.x + hands.x * 1.12 : mid.x - 5, y: a.container.y + hands.y - (hands.drawn ? 4 : 0) };
        for (const p of ring) { if (!p.sceneGoal && !p.moving) this.faceIn(p, mid.x, mid.y); if (Math.random() < 0.5) this.popReaction(p, Math.random() < 0.5 ? 'wow' : 'hearts', randRange(200, 1600)); }
        this.popReaction(b, 'wow', 500, 1500);
        this.showToast(`💍 ${first(a.name)} is proposing to ${first(b.name)}!`, 5000);
        SFX.trophy();
        // The ring, held out between them, with a glint.
        const box = this.lifeObject(sc, this.add.image(at.x, at.y, 'lifeRing').setScale(0));
        const glint = this.lifeObject(sc, this.add.image(at.x, at.y - 4, 'lifeSpark').setScale(0).setBlendMode('ADD'), 9.1e5);
        this.tweens.add({ targets: box, scale: hands.drawn ? 0.21 : 0.32, delay: 450, duration: 260, ease: 'Back.easeOut' });
        this.tweens.add({ targets: glint, scale: hands.drawn ? 0.3 : 0.42, angle: 90, delay: 800, duration: 420, yoyo: true, repeat: 6, repeatDelay: 350 });
        sc.at(1100, () => this.sceneSay(a, 'Will you marry me?', 2600));
        sc.at(5200, () => {
          this.tweens.add({ targets: [box, glint], alpha: 0, duration: 300 });
          this.unpose(a);
          facing();
          if (Math.random() < LIFE.yesChance) this.saidYes(sc, a, b, ring);
          else this.saidNo(sc, a, b, ring, stage);
        });
      });
    });
  }

  saidYes(sc, a, b, ring) {
    this.sceneSay(b, 'YES!!', 2200);
    const ra = this.makeRegular(a), rb = this.makeRegular(b);
    if (ra && rb) {
      this.makeCouple(ra, rb, 'engaged');
      this.tellStory(ra, `Proposed to ${first(rb.name)}, who said yes!`);
      this.tellStory(rb, `Said yes to ${first(ra.name)}!`);
    }
    this.noteDiary(`💍 ${first(a.name)} and ${first(b.name)} got engaged!`);
    a.mood = b.mood = 100;
    this.hops(b, 3, 12);
    this.hops(a, 3, 12, 200);
    this.confettiAt(a.container.x, a.container.y, 18);
    this.confettiAt(b.container.x, b.container.y, 18);
    this.heartsOver(a, 4); this.heartsOver(b, 4);
    this.cheerAround(a, 9);
    SFX.levelUp();
    this.djSays(`Give it up for ${first(a.name)} and ${first(b.name)}!`);
    this.addPopularity(LIFE.popularity);
    sc.at(2600, () => {
      this.faceIn(a, b.container.x, b.container.y, 'dance', true);
      this.faceIn(b, a.container.x, a.container.y, 'dance', true);
      for (const p of ring) if (!p.moving) { this.setPatronAnimation(p, 'dance'); this.hops(p, 2, 6, randRange(0, 900)); }
      this.heartsOver(a, 3);
    });
    sc.at(6000, () => { this.heartsOver(a, 3); this.heartsOver(b, 3); });
    sc.at(10000, () => this.endScene(sc));
  }

  // Oh no. One of them goes home, and someone from the crowd steps in.
  saidNo(sc, a, b, ring, stage) {
    this.sceneSay(b, 'I... I can\'t.', 2200);
    const ra = this.regularOf(a) || this.makeRegular(a), rb = this.regularOf(b);
    this.breakUp(ra, rb);
    if (ra) this.tellStory(ra, `Proposed to ${first(b.name)}. It was a no`);
    if (rb) this.tellStory(rb, `Turned down ${first(a.name)}`);
    this.noteDiary(`💔 ${first(b.name)} said no to ${first(a.name)}`);
    a.mood = Math.min(a.mood, 45);
    sc.at(2400, () => {
      for (const p of ring) this.floatText(p.container.x, p.container.y - CHARACTER_DISPLAY_HEIGHT * 0.9, '😢', '#ffffff');
      this.floatText(a.container.x, a.container.y - CHARACTER_DISPLAY_HEIGHT, '💔', '#ffffff');
      b.leaveAfterScene = true;
      this.releaseFromScene(b, sc);
    });
    sc.at(5200, () => {
      const pal = ring.find((p) => p.inScene === sc);
      if (!pal) { this.endScene(sc); return; }
      this.sceneWalk(pal, stage.x + 1, stage.y - 1, () => {
        this.faceIn(pal, a.container.x, a.container.y, 'idle', true);
        this.sceneSay(pal, 'Come on. Drinks are on me.', 2600);
        sc.at(2800, () => {
          a.mood = Math.min(100, a.mood + 25);
          this.popReaction(a, 'happy', 0);
          this.makeFriends(ra, this.makeRegular(pal));
          sc.at(1200, () => this.endScene(sc));
        });
      });
    });
  }

  // --- The dance circle -------------------------------------------------------------

  // Who the crowd gathers round: someone you know, or a party animal.
  sceneStar(p) {
    return (p.regular ? 1.5 : 0) + (p.type?.key === 'partier' ? 1 : 0);
  }

  circleStage() {
    if (!this.musicPlaying()) return null;
    const crowd = this.lifeCrowd();
    const dancers = crowd.filter((p) => this.canDoClip(p, 'dance'));
    if (crowd.length < 5 || dancers.length < 2) return null;
    const star = shuffle(dancers).sort((a, b) => this.sceneStar(b) - this.sceneStar(a))[0];
    const stage = this.findStage(5, star);
    return stage && this.isDanceFloorTile(stage.x, stage.y) ? { star, stage } : null;
  }

  playCircle(sc, { star, stage }) {
    this.castInScene(sc, star);
    const ring = this.gatherRound(sc, stage, LIFE.ringSpots, [star]);
    const mid = this.stageCentre(stage);
    const onStage = (p, then) => this.sceneWalk(p, stage.x, stage.y, then);
    // Watchers bop and shout while someone goes for it.
    const crowdOn = () => {
      for (const p of ring) {
        if (p.inScene !== sc || p.moving || p.sceneGoal || p === sc.star) continue;
        if (Math.random() < 0.55) this.hops(p, 2, 6, randRange(0, 300));
        if (Math.random() < 0.12) this.popReaction(p, Math.random() < 0.5 ? 'note' : 'excited', 0);
        if (Math.random() < 0.05) this.floatText(p.container.x, p.container.y - CHARACTER_DISPLAY_HEIGHT * 0.9, ['GO!', 'OHHH!', 'WOOO!', 'YES!'][Math.floor(Math.random() * 4)], '#ffd97a');
      }
    };
    // Fast dancing, spins and jumps for a while.
    const solo = (p, ms, done) => {
      sc.star = p;
      const c = p.container, s = c.patronSprite;
      c.patronAnimState = null;
      this.faceFront(p);
      this.setPatronAnimation(p, 'dance');
      s.anims.timeScale = LIFE.soloSpeed;
      const moves = Math.floor(ms / 600);
      for (let i = 1; i <= moves; i++) {
        sc.at(i * 600, () => {
          crowdOn();
          const kind = i % 4;
          if (kind === 0) { this.hops(p, 1, 24); c.scaleX = -c.scaleX; this.confettiAt(c.x, c.y, 4); }
          else if (kind === 2) { // a quick spin: four quarter turns
            for (let k = 0; k < 4; k++) sc.at(k * 110, () => {
              c.patronDir = k % 2 ? 'front' : 'back';
              c.scaleX = (k < 2 ? 1 : -1) * p.scaleVariance;
              c.patronAnimState = null;
              this.setPatronAnimation(p, 'dance');
              s.anims.timeScale = LIFE.soloSpeed;
            });
          } else c.scaleX = -c.scaleX;
        });
      }
      sc.at(ms + 300, () => { this.unpose(p); done(); });
    };
    sc.whenHere([star, ...ring], 9000, () => {});
    onStage(star, () => {
      this.showToast(`🕺 A circle is forming round ${first(star.name)}!`, 4000);
      sc.at(700, () => solo(star, LIFE.soloMs, () => {
        this.cheerAround(star, 7);
        // Someone in the crowd fancies their chances.
        const rival = shuffle(ring.filter((p) => p.inScene === sc && this.canDoClip(p, 'dance')))[0];
        if (!rival) { this.endScene(sc); return; }
        this.sceneSay(rival, 'My turn!', 1600);
        sc.at(1300, () => {
          this.sceneWalk(star, stage.x + 1, stage.y - 1, () => this.faceIn(star, mid.x - 40, mid.y, 'idle', true));
          onStage(rival, () => solo(rival, LIFE.soloMs, () => {
            this.cheerAround(rival, 7);
            sc.at(900, () => {
              const winner = Math.random() < 0.5 ? star : rival;
              const loser = winner === star ? rival : star;
              const rw = this.makeRegular(winner);
              if (rw) this.tellStory(rw, `Won a dance battle against ${first(loser.name)}`);
              const rl = this.regularOf(loser);
              if (rl) this.tellStory(rl, `Lost a dance battle to ${first(winner.name)}`);
              this.noteDiary(`🕺 ${first(winner.name)} beat ${first(loser.name)} in a dance battle`);
              this.djSays(`${first(winner.name)} takes it!`);
              SFX.levelUp();
              winner.mood = 100;
              this.hops(winner, 4, 14);
              this.confettiAt(winner.container.x, winner.container.y, 20);
              this.cheerAround(winner, 8);
              sc.at(1500, () => this.popReaction(loser, 'happy', 0));
              sc.at(3500, () => this.endScene(sc));
            });
          }));
        });
      }));
    });
  }

  // --- The birthday --------------------------------------------------------------------

  birthdayGuest() {
    const crowd = this.lifeCrowd();
    const had = (p) => this.regularOf(p)?.story.some((t) => t.includes('birthday')) || false;
    const who = shuffle(crowd.filter((p) => !had(p))).sort((a, b) => !!b.regular - !!a.regular)[0];
    if (!who || crowd.length < 4 || !this.workedBars().length) return null;
    const stage = this.findStage(4, who);
    return stage && { who, stage };
  }

  playBirthday(sc, { who, stage }) {
    this.castInScene(sc, who);
    const mid = this.stageCentre(stage);
    this.sceneWalk(who, stage.x, stage.y, () => this.faceFront(who));
    const pals = this.gatherRound(sc, stage, 7, [who]);
    // A waiter carries the cake over from the bar.
    const unit = this.workedBars().flat().find((u) => this.barServiceSpot(u));
    const door = this.doorTile();
    const [fx, fy] = unit ? this.barServiceSpot(unit) : [door.gx, door.gy];
    const { sx, sy } = this.gridToScreen(fx, fy);
    const look = unit && unit.staff && unit.staff.container.lookName;
    const container = this.drawPatronCharacterSprite(sx, sy, 1, this.everyoneLook(), this.lookTexture(look || 'bartender:0') || undefined);
    this.propLayer.add(container);
    sc.objects.push(container);
    const waiter = { container, scaleVariance: 1, gx: fx, gy: fy, extra: true };
    const cake = this.add.image(-19, -21, 'lifeCake').setOrigin(0.5, 0.86).setScale(0.36);
    const sparks = [-24, -19, -14].map((x) => this.add.image(x, -47, 'lifeSpark').setScale(0.3).setBlendMode('ADD'));
    container.add([cake, ...sparks]);
    for (const [i, s] of sparks.entries()) this.tweens.add({ targets: s, scale: 0.46, angle: 60, alpha: 0.6, duration: 90 + i * 25, yoyo: true, repeat: -1 });
    sc.objects.push(...sparks);
    this.setPatronDepth(waiter, fx + fy);
    container.setAlpha(0);
    this.tweens.add({ targets: container, alpha: 1, duration: 400 });
    sc.at(1800, () => {
      this.showToast(`🎂 It's ${first(who.name)}'s birthday!`, 4500);
      this.sceneWalk(waiter, stage.x + 1, stage.y - 1, () => {
        this.faceIn(waiter, who.container.x, who.container.y, 'idle', true);
        this.faceIn(who, container.x, container.y, 'idle', true);
        this.popReaction(who, 'wow', 0, 1200);
        for (const p of pals) if (!p.moving && !p.sceneGoal) this.faceIn(p, mid.x, mid.y);
        this.djSays(`Happy birthday, ${first(who.name)}!`);
        // Everyone sings.
        for (let i = 0; i < 7; i++) sc.at(700 + i * 650, () => {
          for (const p of pals) {
            if (Math.random() < 0.45) this.hops(p, 1, 5, randRange(0, 200));
            if (Math.random() < 0.35) this.popReaction(p, 'note', 0, 900);
          }
        });
        sc.at(2600, () => this.sceneSay(pals[0] || waiter, 'Happy birthday to you!', 2400));
        sc.at(5600, () => this.sceneSay(waiter, 'Make a wish!', 1500));
        sc.at(7300, () => {
          for (const s of sparks) { this.tweens.killTweensOf(s); s.blownOut = true; s.setVisible(false); } // blown out
          this.floatText(container.x - 18, container.y - 50, '💨', '#ffffff');
          this.confettiAt(who.container.x, who.container.y, 24);
          SFX.partyHorn();
          who.mood = 100;
          this.hops(who, 3, 11);
          this.cheerAround(who, 7);
          const r = this.makeRegular(who);
          if (r) this.tellStory(r, 'Had a birthday party here');
          this.noteDiary(`🎂 ${first(who.name)} had a birthday party`);
        });
        sc.at(10000, () => {
          this.sceneWalk(waiter, fx, fy, () => this.tweens.add({ targets: container, alpha: 0, duration: 300 }));
          this.faceFront(who);
          this.setPatronAnimation(who, 'dance');
          for (const p of pals) if (!p.moving) this.setPatronAnimation(p, 'dance');
          sc.whenHere([waiter], 9000, () => sc.at(400, () => this.endScene(sc)));
        });
      }, 420);
    });
  }

  // --- The power goes out ---------------------------------------------------------------

  playBlackout(sc) {
    this.startBlackout();
    SFX.denied();
    const cast = this.lifeCrowd().filter((p) => this.castInScene(sc, p));
    for (const p of this.patrons) if (!p.gone && !p.leaving && Math.random() < 0.4) this.popReaction(p, 'wow', randRange(300, 1500), 1100);
    sc.at(1500, () => this.djSays('Uh... nobody panic!'));
    // One phone light goes up, then another, then all of them.
    const holders = shuffle(this.patrons.filter((p) => !p.gone && !p.leaving && (cast.includes(p) || p.sitting)));
    const lightUp = (p) => {
      const c = p.container;
      if (!c.active || p.gone) return;
      if (p.inScene !== sc && !p.sitting) return; // got up and went off
      if (p.moving) { sc.at(300, () => lightUp(p)); return; } // finishing a step
      if (!p.sitting) { this.faceFront(p); this.setPatronAnimation(p, 'idle'); }
      const side = c.scaleX < 0 ? 1 : -1;
      const light = this.lifeObject(sc, this.add.image(c.x + side * 15, c.y - CHARACTER_DISPLAY_HEIGHT * 0.62, 'lifePhone').setBlendMode('ADD').setScale(0), 8.1e5);
      this.tweens.add({ targets: light, scale: 0.85, y: c.y - CHARACTER_DISPLAY_HEIGHT * 0.98, duration: 420, ease: 'Back.easeOut', onComplete: () => {
        // Swaying together, slowly.
        this.tweens.add({ targets: light, x: light.x + 11, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      } });
      if (!p.sitting && c.patronSprite) this.tweens.add({ targets: c.patronSprite, angle: { from: -3, to: 3 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    };
    holders.forEach((p, i) => sc.at(2600 + Math.min(i, 3) * 700 + Math.max(0, i - 3) * 130 + randRange(0, 150), () => lightUp(p)));
    sc.at(5200, () => { if (this.blackout) this.tweens.add({ targets: this.blackout, alpha: LIFE.phoneDarkness, duration: 1500 }); });
    sc.at(LIFE.blackoutMs, () => {
      this.endBlackout();
      for (const o of sc.objects) { this.tweens.killTweensOf(o); this.tweens.add({ targets: o, alpha: 0, duration: 250 }); }
      SFX.levelUp();
      this.djSays('And we\'re BACK!');
      this.noteDiary('🔌 The power went out, and everyone held up their phones');
      for (const p of cast) {
        this.unpose(p);
        this.hops(p, 3, 10, randRange(0, 300));
        p.mood = Math.min(100, p.mood + LIFE.cheerMood);
        this.popReaction(p, 'excited', randRange(0, 600));
      }
      sc.at(1800, () => this.endScene(sc));
    });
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
    this.blackout = dark;
    dark.setAlpha(0); // it flickers before it goes
    this.tweens.chain({ targets: dark, tweens: [{ alpha: 0.6, duration: 70 }, { alpha: 0.1, duration: 90 }, { alpha: LIFE.darkness, duration: 160 }] });
    Music.setCut(true);
  }

  endBlackout() {
    const dark = this.blackout;
    if (!dark) return;
    this.blackout = null;
    this.tweens.killTweensOf(dark);
    this.tweens.add({ targets: dark, alpha: 0, duration: 300, onComplete: () => dark.destroy() });
    Music.setCut(false);
  }

  // --- The conga line -------------------------------------------------------------------

  // Who leads and the way round the room: { leader, route }.
  congaRoute() {
    if (!this.musicPlaying()) return null;
    const crowd = this.lifeCrowd();
    if (crowd.length < 6) return null;
    const leader = shuffle(crowd).sort((a, b) => !!b.regular - !!a.regular)[0];
    const route = this.lapRoute([leader.gx, leader.gy], 5);
    return route && route.length >= LIFE.congaStart * 2 + 14 ? { leader, route: route.slice(0, LIFE.congaSteps) } : null;
  }

  // The way round the room from a tile, tile by tile, `legs` sides of it.
  lapRoute(from0, legs) {
    const reach = this.doorReach();
    const door = this.keepOffTiles(); // nor through the bar lines
    const tiles = [...reach].filter((k) => !door.has(k)).map((k) => k.split(',').map(Number));
    if (tiles.length < 30) return null;
    // Round the four sides of the room, starting with the side nearest them.
    const W = this.gridW, H = this.gridH;
    const corners = [[W * 0.2, H * 0.8], [W * 0.8, H * 0.8], [W * 0.8, H * 0.25], [W * 0.35, H * 0.3]];
    const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    const from = corners.indexOf([...corners].sort((a, b) => d(a, from0) - d(b, from0))[0]);
    let at = from0;
    const route = [at];
    for (let i = 0; i < legs; i++) {
      const want = corners[(from + i) % 4];
      const to = tiles.reduce((a, b) => (d(b, want) < d(a, want) ? b : a));
      const leg = this.findPath(at[0], at[1], to[0], to[1]);
      if (leg && leg.length) { route.push(...leg); at = to; }
    }
    return route;
  }

  playConga(sc, { leader, route }) {
    this.castInScene(sc, leader);
    const gap = 2; // tiles from one to the next
    const start = LIFE.congaStart * gap;
    // The first few line up behind; the head of the line goes to route[start].
    const line = [leader];
    for (const p of this.nearestCrowd(leader.gx, leader.gy, LIFE.congaStart, [leader])) if (this.castInScene(sc, p)) line.push(p);
    this.sceneSay(leader, 'CONGA!!', 2000);
    this.hops(leader, 2, 10);
    sc.at(900, () => {
      line.forEach((p, k) => this.sceneWalk(p, ...route[start - k * gap]));
      sc.whenHere([...line], 9000, () => {
        this.showToast(`🎉 ${first(leader.name)} started a conga line!`, 4000);
        SFX.partyHorn();
        const joined = new Set(line);
        const beat = (head) => {
          if (head >= route.length || line.some((p) => p.gone)) { this.finishConga(sc, leader, line); return; }
          // Anyone close to the tail joins on.
          const tail = route[head - line.length * gap];
          if (tail && line.length < LIFE.congaMax) {
            const next = this.nearestCrowd(tail[0], tail[1], 1)[0];
            const way = next && !next.moving && !joined.has(next) && this.findPath(next.gx, next.gy, tail[0], tail[1]);
            if (way && way.length <= 3 && this.castInScene(sc, next)) { line.push(next); joined.add(next); this.popReaction(next, 'excited', 0); }
          }
          line.forEach((p, k) => {
            const to = route[head - k * gap];
            if (!to) return;
            if (p.gx !== to[0] || p.gy !== to[1]) this.sceneHop(p, to, LIFE.congaStepMs * 0.96);
            this.hops(p, 1, (head + k) % 2 ? 4 : 10);
            const s = p.container.patronSprite;
            if (s) s.angle = (head + k) % 2 ? 5 : -5;
          });
          if (head % 3 === 0) this.confettiAt(leader.container.x, leader.container.y, 5);
          if (head % 4 === 0) this.popReaction(line[Math.floor(Math.random() * line.length)], 'note', 0, 900);
          // People they pass cheer them on.
          if (head % 3 === 0) for (const p of this.patrons) if (!p.inScene && !p.gone && Math.abs(p.gx - leader.gx) + Math.abs(p.gy - leader.gy) <= 2) { this.popReaction(p, 'happy', 0); p.mood = Math.min(100, p.mood + 2); }
          sc.at(LIFE.congaStepMs, () => beat(head + 1));
        };
        beat(start + 1);
      });
    });
  }

  finishConga(sc, leader, line) {
    const r = this.makeRegular(leader);
    if (r) this.tellStory(r, `Led a conga line of ${line.length}`);
    this.noteDiary(`🎉 ${first(leader.name)} led a conga line of ${line.length}`);
    for (const p of line) {
      this.unpose(p);
      this.faceFront(p);
      p.container.patronAnimState = null;
      this.setPatronAnimation(p, 'idle');
      p.mood = Math.min(100, p.mood + LIFE.cheerMood);
      this.hops(p, 3, 11, randRange(0, 300));
      this.popReaction(p, 'excited', randRange(0, 500));
    }
    this.confettiAt(leader.container.x, leader.container.y, 20);
    SFX.levelUp();
    sc.at(1700, () => this.endScene(sc));
  }
}
