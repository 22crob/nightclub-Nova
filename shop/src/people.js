// The shopkeeper and the customers: come in, browse, queue, pay, leave.
import * as THREE from 'three';
import { makeChar, makeItem, clips } from './models.js';
import { makePotion } from './build.js';
import { DOOR } from './room.js';
import { findPath, isFree } from './walk.js';

const PI = Math.PI;
// Where people stand to browse, and which way they face (0 = toward the front).
const SPOTS = {
  weapons: [[-5.8, -4.4, PI], [-3.7, -4.4, PI], [-1.6, -4.4, PI]],
  magic: [[-3.7, 1.9, PI], [-2.0, 1.9, PI], [-2.9, -1.1, 0]],
  potions: [[0.9, 5.0, PI], [2.3, 5.0, PI]],
  barrels: [[5.6, 2.5, PI / 2], [5.6, 3.9, PI / 2]],
};
const QUEUE = [[4.6, -0.85], [4.6, 0.6], [4.6, 2.0]];

const KINDS = [
  { model: 'Knight', wants: [
    ['weapons', 'sword_1handed', 60, 'I need a sword. Swamp troll.'],
    ['weapons', 'shield_badge_color', 45, 'Something dragon-proof, please.'],
    ['potions', 'potion:red', 20, 'A healing potion. Make it two.']] },
  { model: 'Barbarian', wants: [
    ['weapons', 'axe_2handed', 85, 'BIG axe. How much?'],
    ['potions', 'potion:amber', 25, 'This one is ale, yes?'],
    ['weapons', 'shield_round_barbarian', 40, 'Shield. Old one got eaten.']] },
  { model: 'Mage', wants: [
    ['barrels', 'staff', 120, 'This staff hums. I love it.'],
    ['magic', 'spellbook_closed', 70, 'Is this book safe to open?'],
    ['magic', 'wand', 55, 'My last wand exploded.'],
    ['potions', 'potion:blue', 30, 'Blue. It has to be blue.']] },
  { model: 'Rogue', wants: [
    ['weapons', 'dagger', 35, 'A dagger. For… cheese.'],
    ['barrels', 'bow_withString', 65, 'A bow for the north woods.'],
    ['potions', 'potion:green', 25, 'Does this cure poison?']] },
  { model: 'Rogue_Hooded', wants: [
    ['weapons', 'dagger', 35, 'You never saw me.'],
    ['barrels', 'crossbow_1handed', 75, 'Got anything quieter?'],
    ['potions', 'potion:purple', 40, 'No questions about the purple one.']] },
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const WALK = 2.1;

class Person {
  constructor(scene, model) {
    this.obj = makeChar(model);
    this.pos = this.obj.position;
    this.mixer = new THREE.AnimationMixer(this.obj);
    this.actions = {};
    this.face = 0;
    this.path = [];
    scene.add(this.obj);
    this.play('Idle_A');
  }

  play(name, { once = false, speed = 1 } = {}) {
    if (this.clip === name && !once) return;
    const a = (this.actions[name] ??= this.mixer.clipAction(clips[name]));
    a.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.timeScale = speed;
    a.fadeIn(0.2).play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.2);
    this.cur = a;
    this.clip = name;
  }

  go(x, z, face) {
    this.path = findPath(this.pos, { x, z });
    this.goalFace = face;
  }

  // Returns true once the person has arrived.
  move(dt, others) {
    if (this.path.length) {
      const t = this.path[0], dx = t.x - this.pos.x, dz = t.z - this.pos.z, d = Math.hypot(dx, dz);
      const step = WALK * dt;
      if (d <= step) {
        this.pos.x = t.x; this.pos.z = t.z;
        this.path.shift();
      } else {
        let vx = dx / d, vz = dz / d;
        for (const o of others) { // step aside for each other
          const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z, od = Math.hypot(ox, oz);
          if (o === this || od > 1.2 || od < 0.01) continue;
          const k = (1.2 - od) * 1.1;
          vx += (ox / od - oz / od) * k; vz += (oz / od + ox / od) * k;
        }
        const nx = this.pos.x + vx * step, nz = this.pos.z + vz * step;
        if (isFree(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
        else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; }
        this.face = Math.atan2(vx, vz);
      }
      this.play('Walking_A', { speed: 1.15 });
    } else {
      if (this.clip === 'Walking_A') this.play('Idle_A');
      if (this.goalFace !== undefined) this.face = this.goalFace;
    }
    const r = this.obj.rotation;
    r.y += Math.atan2(Math.sin(this.face - r.y), Math.cos(this.face - r.y)) * Math.min(1, dt * 9);
    return !this.path.length;
  }

  hold(item) {
    const hand = this.obj.getObjectByName('handslotr');
    hand.clear();
    if (!item) return;
    const [kind, key] = item.split(':');
    const o = key ? makePotion(key) : makeItem(kind);
    if (key) o.position.y = -0.15;
    hand.add(o);
  }
}

export class Shop {
  constructor(scene, ui) {
    this.scene = scene;
    this.ui = ui;
    this.people = [];
    this.gold = 0;
    this.sold = 0;
    this.nextArrival = 0;
    this.lastKind = null;
    this.keeper = new Person(scene, 'Ranger');
    for (const n of ['Ranger_Cape', 'Ranger_Quiver']) this.keeper.obj.getObjectByName(n).visible = false;
    this.keeper.pos.set(4.6, 0.4, -3.45); // up on the step behind the counter
  }

  arrive(x = -19) {
    let kind;
    do kind = pick(KINDS); while (kind === this.lastKind);
    const wants = kind.wants.filter(([area]) => this.freeSpot(area));
    if (!wants.length) return null;
    this.lastKind = kind;
    const p = new Person(this.scene, kind.model);
    p.pos.set(x, 0, DOOR.z);
    p.obj.rotation.y = p.face = PI / 2;
    [p.area, p.item, p.price, p.line] = pick(wants);
    p.spot = this.freeSpot(p.area);
    p.state = 'browse';
    p.go(...p.spot);
    this.people.push(p);
    return p;
  }

  freeSpot(area) {
    return pick(SPOTS[area].filter((s) => !this.people.some((p) => p.spot === s)));
  }

  queue() { return this.people.filter((p) => p.state === 'queue' || p.state === 'pay').sort((a, b) => a.joined - b.joined); }

  update(dt, t) {
    this.nextArrival -= dt;
    if (this.nextArrival <= 0) {
      if (this.people.length < 6) this.arrive();
      this.nextArrival = 3.5 + Math.random() * 4;
    }
    for (const p of [...this.people]) {
      const there = p.move(dt, this.people);
      p.wait = (p.wait ?? 0) - dt;
      if (p.state === 'browse' && there) {
        p.state = 'look';
        p.wait = 1.5 + Math.random() * 2;
        p.play('Idle_B');
      } else if (p.state === 'look' && p.wait <= 0) {
        p.state = 'grab';
        p.play('Interact', { once: true });
        p.wait = clips.Interact.duration;
      } else if (p.state === 'grab') {
        if (!p.has && p.wait < clips.Interact.duration * 0.5) { p.hold(p.item); p.has = true; }
        if (p.wait <= 0 && this.queue().length < QUEUE.length) {
          p.state = 'queue';
          p.joined = t;
          p.spot = null;
        } else if (p.wait <= 0) p.play('Idle_A');
      } else if (p.state === 'pay') {
        if (!p.paid && p.wait < 1.1) {
          p.paid = true;
          this.gold += p.price;
          this.sold++;
          this.ui.sale(p, this.gold, this.sold);
          this.keeper.play('Interact', { once: true });
        }
        if (p.wait <= 0) {
          p.state = 'leave';
          this.ui.hush(p);
          p.go(-19, DOOR.z + (Math.random() - 0.5), -PI / 2);
          this.keeper.play('Idle_A');
        }
      } else if (p.state === 'leave' && there) {
        this.scene.remove(p.obj);
        p.mixer.stopAllAction();
        this.people.splice(this.people.indexOf(p), 1);
      }
      if (p.state === 'queue') {
        const i = this.queue().indexOf(p);
        if (p.place !== i) { p.place = i; p.go(...QUEUE[i], PI); }
        else if (i === 0 && there) {
          p.state = 'pay';
          p.wait = 3.8;
          p.play('Use_Item', { once: true });
          this.ui.say(p, p.line);
        }
      }
      p.mixer.update(dt);
    }
    this.keeper.mixer.update(dt);
  }

  doorWanted() {
    return this.people.some((p) => Math.abs(p.pos.x + 8) < 2.2 && p.path.length);
  }
}
