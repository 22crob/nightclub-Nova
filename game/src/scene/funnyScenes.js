// ClubScene methods: the funny club life scenes (listed with the others in
// LIFE_SCENES, clubLife.js; settings are LIFE.sleeper and LIFE.sneak in
// config.js). Someone nods off in their seat, sleep mask and all, until the
// bouncer or the DJ wakes them; and someone in a fake moustache slips past
// the line, and the bouncer chases them round the club.
// Mixed into ClubScene (see ClubScene.js); `this` is the scene.
import { CHARACTER_DISPLAY_HEIGHT, LIFE } from '../config.js';
import { SFX } from '../sfx.js';
import { randRange } from '../util.js';

const first = (name) => String(name || 'Someone').split(' ')[0];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class FunnyScenesMixin {
  // The first bouncer, if he's standing around with nothing to do.
  freeBouncer() {
    const g = this.guard;
    return g && !g.target && !g.goal && !g.moving && !this.argument ? g : null;
  }

  // Takes the bouncer into a scene (endScene() gives him back). `target`
  // keeps him from walking home or going after anyone else meanwhile.
  bouncerInScene(sc, target) {
    const g = this.freeBouncer();
    if (!g) return null;
    g.target = target;
    g.extra = true;
    sc.guard = g;
    return g;
  }

  // --- Asleep in a booth --------------------------------------------------------

  sleeperGuest() {
    if (!this.freeBouncer()) return null;
    const who = this.patrons.filter((p) => p.sitting && !p.moving && !p.gone && !p.leaving && !p.inScene && !p.celeb && !p.troublemaker && !p.arguing
      && p.seat && p.container.patronDir === 'front' && !(p.activity && p.activity.kind === 'drink'));
    return who.length && this.lifeCrowd().length >= 2 ? pick(who) : null;
  }

  // Someone sitting down joins the scene without getting up.
  castSeated(sc, p) {
    this.endChat(p);
    p.inScene = sc;
    p.sceneFrom = this.time.now;
    p.activity = { kind: 'scene' };
    p.container.patronAnimState = null;
    this.setPatronAnimation(p, 'sit');
    sc.cast.push(p);
  }

  // Up to n free tiles round a seat to stand and look from, not in front of it.
  tilesRound(p, n) {
    const reach = this.doorReach();
    const off = this.keepOffTiles();
    const c = p.container;
    const spots = [];
    for (let x = p.gx - 4; x <= p.gx + 4; x++) {
      for (let y = p.gy - 4; y <= p.gy + 4; y++) {
        if (!reach.has(`${x},${y}`) || off.has(`${x},${y}`)) continue;
        const { sx, sy } = this.gridToScreen(x, y);
        const dx = Math.abs(sx - c.x), dy = sy - c.y;
        if (dy > 0 && dx < 48) continue; // they'd hide the sleeper
        spots.push({ x, y, sx, d: Math.hypot(dx, dy * 1.6) });
      }
    }
    spots.sort((a, b) => a.d - b.d);
    const out = [];
    for (const s of spots) if (out.length < n && !out.some((o) => Math.abs(o.sx - s.sx) < 30)) out.push(s);
    return out;
  }

  playSleeper(sc, who) {
    const def = LIFE.sleeper;
    this.castSeated(sc, who);
    const c = who.container;
    const s = c.patronSprite;
    const name = first(who.name);
    this.sceneSay(who, 'Just... resting my eyes...', 2000);
    let asleep = false;
    let mask = null;
    const snore = () => {
      if (!asleep || !c.active) return;
      if (c.visible) {
        const z = this.add.text(c.x + 10, c.y - CHARACTER_DISPLAY_HEIGHT * 0.86, 'Z', { fontFamily: 'Arial Black, Arial', fontSize: '17px', color: '#ffffff', stroke: '#2a2f5a', strokeThickness: 4 }).setOrigin(0.5).setScale(0.5).setDepth(9.2e5);
        this.world.add(z);
        this.tweens.add({ targets: z, y: z.y - 42, x: z.x + 20, scale: 1.3, duration: 1900, ease: 'Sine.easeOut' });
        this.tweens.add({ targets: z, alpha: 0, delay: 1100, duration: 800, onComplete: () => z.destroy() });
      }
      sc.at(750, snore);
    };
    const pals = [];
    sc.at(2300, () => {
      asleep = true;
      mask = this.wearPiece(c, 'sleepMask');
      if (mask) sc.objects.push(mask);
      if (s) this.tweens.add({ targets: s, angle: { from: 0, to: def.lean }, duration: 900, ease: 'Sine.easeInOut', onComplete: () => {
        if (asleep) this.tweens.add({ targets: s, angle: def.lean - 3, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      } });
      snore();
    });
    sc.at(4200, () => {
      this.showToast(`😴 ${name} has fallen asleep!`, 4500);
      const spots = this.tilesRound(who, def.pals);
      for (const p of this.nearestCrowd(who.gx, who.gy, spots.length, [who])) {
        if (!this.castInScene(sc, p)) continue;
        pals.push(p);
        const to = spots.shift();
        this.sceneWalk(p, to.x, to.y, () => { this.faceIn(p, c.x, c.y, 'idle', true); this.popReaction(p, 'wow', 200, 1000); });
      }
      sc.whenHere([...pals], 8000, () => {
        if (pals[0]) this.sceneSay(pals[0], `Is ${name} asleep?`, 2000);
        sc.at(2200, () => { if (pals[1]) this.sceneSay(pals[1], 'Shhh! Don\'t wake them!', 2000); });
        sc.at(3200, () => { for (const p of pals) { this.popReaction(p, 'happy', randRange(0, 700)); this.hops(p, 2, 4, randRange(0, 500)); } });
        sc.at(5200, () => (Math.random() < 0.5 ? byBouncer() : byDj()));
      });
    });
    const wake = (line) => {
      if (!asleep) return;
      asleep = false;
      if (mask && mask.active) mask.destroy();
      this.unpose(who);
      this.hops(who, 2, 14);
      this.popReaction(who, 'wow', 0, 1100);
      this.sceneSay(who, line, 2400);
      sc.at(500, () => { for (const p of pals) if (p.inScene === sc) { this.popReaction(p, 'excited', randRange(0, 400)); this.hops(p, 3, 7, randRange(0, 300)); p.mood = Math.min(100, p.mood + LIFE.cheerMood); } });
      who.mood = Math.min(100, who.mood + LIFE.cheerMood); // a nap does wonders
      const r = this.regularOf(who);
      if (r) this.tellStory(r, 'Fell asleep in the middle of the club');
      this.noteDiary(`😴 ${name} fell asleep in the middle of the club`);
      sc.at(3200, () => this.endScene(sc));
    };
    // The bouncer comes over for a word, or the DJ does it from the booth.
    const byBouncer = () => {
      const g = this.bouncerInScene(sc, who);
      const spot = g && (who.seat && this.seatAccessTile(who.seat.rec, who.seat.i) || this.tileNextTo(who, who, g));
      if (!spot) { byDj(); return; }
      this.guardWalkTo(spot[0], spot[1], () => {
        if (this.lifeScene !== sc) return;
        this.faceToward(g, c.x, c.y);
        g.container.patronAnimState = null;
        this.setPatronAnimation(g, 'idle');
        this.sceneSay(g, pick(['Wakey wakey.', 'This isn\'t a hotel.', 'Ahem.']), 1900);
        sc.at(2100, () => { SFX.whistle(); wake(pick(['I\'m awake! I\'m awake!', 'Five more minutes...', 'I wasn\'t sleeping!'])); });
      }, g);
    };
    const byDj = () => {
      this.djSays(`WAKE UP, ${name.toUpperCase()}!!`);
      SFX.partyHorn();
      sc.at(900, () => wake(pick(['WHAT?! I\'m up!', 'Did I miss the song?!', 'I\'m awake! I\'m awake!'])));
    };
  }

  // --- Past the line ----------------------------------------------------------------

  sneakPlan() {
    if (!this.hasCharacterSprites() || !this.freeBouncer() || this.lifeCrowd().length < 4) return null;
    const door = this.doorTile();
    if (this.isBlockingProp(door.gx, door.gy)) return null;
    // Somewhere in the thick of it to blend in, then a lap of the room.
    const stage = this.findStage(0);
    const way = stage && this.findPath(door.gx, door.gy, stage.x, stage.y);
    if (!way || way.length < 3) return null;
    const lap = this.lapRoute([stage.x, stage.y], 4);
    return lap && lap.length >= LIFE.sneak.lapMin ? { stage, lap: lap.slice(1, LIFE.sneak.lapMax) } : null;
  }

  playSneak(sc, { stage, lap }) {
    const def = LIFE.sneak;
    const door = this.doorTile();
    const at = this.gridToScreen(door.gx, door.gy);
    const container = this.drawPatronCharacterSprite(at.sx, at.sy, 1, undefined, true);
    this.propLayer.add(container);
    sc.objects.push(container);
    const sneak = { container, scaleVariance: 1, gx: door.gx, gy: door.gy, extra: true };
    this.wearPiece(container, 'disguise');
    this.wearPiece(container, 'fedora', false);
    this.setPatronDepth(sneak, door.gx + door.gy);
    container.setAlpha(0);
    this.tweens.add({ targets: container, alpha: 1, duration: 400 });
    const guard = this.bouncerInScene(sc, sneak);
    if (!guard) { this.endScene(sc); return; }
    // Off down the street, and the scene's over.
    const gone = (diary) => {
      this.noteDiary(diary);
      this.tweens.add({ targets: container, alpha: 0, duration: 350, onComplete: () => {
        if (this.lifeScene !== sc) return;
        this.streetLeaver(container.patronCharacter, container.patronTex);
        sc.at(1200, () => this.endScene(sc));
      } });
    };
    const near = (who, within) => this.patrons.filter((p) => !p.gone && !p.leaving && Math.abs(p.gx - who.gx) + Math.abs(p.gy - who.gy) <= within);
    // In on tiptoe, then dancing like they've been here all night.
    sc.at(500, () => this.sceneSay(sneak, 'Act natural...', 1900));
    sc.at(1600, () => this.showToast('🥸 Somebody just slipped past the line...', 4000));
    this.sceneWalk(sneak, stage.x, stage.y, () => {
      this.faceFront(sneak);
      this.setPatronAnimation(sneak, 'dance');
      for (const p of near(sneak, 3).slice(0, 2)) this.popReaction(p, 'wow', randRange(200, 900), 1000);
      sc.at(2600, () => {
        this.faceIn(guard, container.x, container.y);
        this.sceneSay(guard, pick(['Hey! You\'re not on the list!', 'Hold on. That moustache is FAKE!', 'You! Back of the line!']), 2000);
        SFX.whistle();
        sc.at(1000, () => { this.faceIn(sneak, guard.container.x, guard.container.y); this.sceneSay(sneak, 'Uh oh.', 1100); this.hops(sneak, 1, 14); });
        sc.at(1900, run);
      });
    }, def.tiptoeMs);

    let over = false; // the chase is done, one way or the other
    let startedAt = 0;
    const run = () => {
      startedAt = this.time.now;
      const escapes = Math.random() < def.escapeChance;
      const leg = (i) => {
        if (over || this.lifeScene !== sc) return;
        if (i >= lap.length) {
          if (!escapes) { giveUp(); return; }
          // Straight back out the way they came.
          this.sceneWalk(sneak, door.gx, door.gy, () => {
            if (over) return;
            over = true;
            this.sceneSay(sneak, 'Best night EVER!', 1500);
            sc.at(300, () => this.sceneSay(guard, 'Every. Single. Night.', 2200));
            sc.at(900, () => gone('🥸 Someone in a fake moustache got in without queuing, and got away'));
          }, def.runMs);
          return;
        }
        const [x, y] = lap[i];
        if (this.isBlockingProp(x, y)) { leg(lap.length); return; } // something was just built there
        if (i % 4 === 0) for (const p of near(sneak, 2)) if (!p.inScene && Math.random() < 0.7) this.popReaction(p, Math.random() < 0.5 ? 'wow' : 'excited', 0, 900);
        this.dustPuff(sneak);
        this.sceneHop(sneak, [x, y], def.runMs, () => leg(i + 1));
      };
      leg(0);
      sc.at(def.headStartMs, chase);
    };
    const giveUp = () => { container.patronAnimState = null; this.faceFront(sneak); this.setPatronAnimation(sneak, 'idle'); this.hops(sneak, 3, 4); };
    const chase = () => {
      if (over || this.lifeScene !== sc) return;
      const apart = Math.abs(guard.gx - sneak.gx) + Math.abs(guard.gy - sneak.gy);
      const path = this.findPath(guard.gx, guard.gy, sneak.gx, sneak.gy);
      if (apart <= 1 || !path || !path.length) {
        if (!sneak.moving && !sneak.sceneGoal) { caught(); return; }
        // Nearly had them! Stops for breath, and they're off again.
        if (this.time.now - startedAt > 1500 && !guard.speech) this.sceneSay(guard, 'Get back here!', 1200);
        this.setPatronAnimation(guard, 'idle');
        sc.at(450, chase);
        return;
      }
      this.sceneHop(guard, path[0], def.guardMs, chase);
    };
    const caught = () => {
      over = true;
      this.faceIn(guard, container.x, container.y);
      this.faceIn(sneak, guard.container.x, guard.container.y, 'idle', true);
      this.sceneSay(sneak, pick(['Okay, okay! You got me.', 'Was it the moustache?', 'Worth it!']), 1900);
      sc.at(2000, () => this.sceneSay(guard, pick(['Nice moustache. Out.', 'Back of the line, pal.', 'Out you go.']), 1900));
      sc.at(3000, () => {
        for (const p of near(sneak, 4)) if (!p.inScene) { this.popReaction(p, 'happy', randRange(0, 600)); p.mood = Math.min(100, p.mood + 3); }
        this.sceneWalk(sneak, door.gx, door.gy, () => gone('🥸 The bouncer caught someone in a fake moustache who skipped the line'), 420);
        sc.at(500, () => this.sceneWalk(guard, door.gx + 1, door.gy, () => this.setPatronAnimation(guard, 'idle'), 420));
      });
    };
  }

  // A little puff of dust off someone's heels.
  dustPuff(p) {
    const { x, y } = p.container;
    if (this.guestsHidden) return;
    for (let i = 0; i < 2; i++) {
      const puff = this.add.circle(x + randRange(-7, 7), y - randRange(0, 5), 5, 0xd8d2e6, 0.75).setDepth(p.gx + p.gy - 0.01);
      this.propLayer.add(puff);
      this.tweens.add({ targets: puff, y: puff.y - randRange(6, 13), scale: randRange(1.3, 2), alpha: 0, duration: randRange(380, 620), ease: 'Sine.easeOut', onComplete: () => puff.destroy() });
    }
  }

  // --- What they wear -----------------------------------------------------------------

  // Drawn like the party costumes (partyFx.js), round the guests' eye line.
  draw_sleepMask(g) {
    const y = -53;
    g.lineStyle(2.5, 0x2a1440, 1).lineBetween(-19, y - 2, 19, y - 2);
    g.fillStyle(0x7a4fd0, 1).lineStyle(1.8, 0x2a1440, 1);
    g.beginPath();
    g.moveTo(-15, y - 6); g.lineTo(15, y - 6); g.lineTo(17, y); g.lineTo(14, y + 7); g.lineTo(5, y + 7); g.lineTo(0, y + 3); g.lineTo(-5, y + 7); g.lineTo(-14, y + 7); g.lineTo(-17, y);
    g.closePath(); g.fillPath(); g.strokePath();
    // Two sleepy closed eyes stitched on it.
    g.lineStyle(1.8, 0xffffff, 1);
    for (const x of [-8, 8]) {
      g.beginPath(); g.arc(x, y - 2, 4.5, 0.12 * Math.PI, 0.88 * Math.PI, false); g.strokePath();
      g.lineBetween(x - 3.5, y + 2, x - 4.8, y + 4).lineBetween(x, y + 3, x, y + 5).lineBetween(x + 3.5, y + 2, x + 4.8, y + 4);
    }
  }

  // A detective's hat, pulled down over the hair.
  draw_fedora(g) {
    const y = -65;
    g.fillStyle(0x6b4a2e, 1).lineStyle(2, 0x21130a, 1);
    g.beginPath(); g.moveTo(-14, y); g.lineTo(-11, y - 15); g.lineTo(-4, y - 18); g.lineTo(0, y - 15); g.lineTo(5, y - 18); g.lineTo(12, y - 15); g.lineTo(15, y); g.closePath(); g.fillPath(); g.strokePath();
    g.fillStyle(0x21130a, 1).fillRect(-13, y - 6, 27, 5);
    g.fillStyle(0x7d5836, 1).lineStyle(2, 0x21130a, 1).fillEllipse(0.5, y + 1, 47, 9).strokeEllipse(0.5, y + 1, 47, 9);
  }

  // Round glasses, a big nose and a moustache.
  draw_disguise(g) {
    const y = -53;
    g.fillStyle(0xffffff, 0.25).fillCircle(-8, y, 7).fillCircle(9, y, 7);
    g.lineStyle(2.4, 0x14101c, 1).strokeCircle(-8, y, 7).strokeCircle(9, y, 7).lineBetween(-1.5, y - 1, 2.5, y - 1);
    g.lineStyle(3.4, 0x2b1a10, 1).lineBetween(-14, y - 11, -4, y - 9).lineBetween(5, y - 9, 15, y - 11);
    g.fillStyle(0xf0a07c, 1).lineStyle(1.4, 0x5a2a18, 1).fillEllipse(0.5, y + 5, 7, 8).strokeEllipse(0.5, y + 5, 7, 8);
    g.fillStyle(0x2b1a10, 1);
    g.fillEllipse(-4.5, y + 11, 11, 5.5).fillEllipse(5.5, y + 11, 11, 5.5);
  }
}
