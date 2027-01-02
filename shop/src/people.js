// The shopkeeper and the customers: come in, choose, judge the price, queue, pay, leave.
import * as THREE from 'three';
import { makeChar, dress, clips } from './models.js';
import { Bucket } from './build.js';
import { modelOf } from './furniture.js';
import { wear, undress } from './worn.js';
import { inCrate } from './stockroom.js';
import { ITEMS, DAY_LENGTH, ARRIVAL, NEWS_PAY, SIGN, TILL, STAFF, HEROES, ARMOR, BUYER } from './data.js';
import { S, level, charm, priceOf, wanted, unlocked, displays, room, gaps, nextFor, putOut, storeCount, costOfSold, noRoomFor } from './state.js';
import { forgeOf, worthOf, priceOfArmor } from './forge.js';
import { asking, dueBack, heroOf, heroPull, partyOf, nameOf } from './heroes.js';
import { DOOR, STREET_X, SMITH, toFloor } from './walk.js';

const PI = Math.PI, WALK = 2.3, PATIENCE = 30;
const KINDS = { K: 'Knight', B: 'Barbarian', M: 'Mage', R: 'Rogue', H: 'Rogue_Hooded' };
const LINES = {
  ale: ['This one is ale, yes?', 'For courage. Mostly.'], heal: ['A healing potion, please.', 'I bruise easily.'],
  dagger: ['A dagger. For… cheese.', 'You never saw me.'], mana: ['Blue. It has to be blue.', 'I ran dry mid-duel.'],
  round: ['My old one got eaten.', 'Nice and round.'], sword: ['I need a sword. Swamp troll.', 'Pointy. Good.'],
  wand: ['My last wand exploded.', 'It tingles!'], cure: ['Does this cure mushrooms?', 'Quickly, please.'],
  axe: ['Small axe. Cute.', 'For wood. Sure.'], book: ['Is this safe to open?', 'I promise to read it quietly.'],
  bow: ['A bow for the north woods.', 'Lovely string.'], vanish: ['No questions about this one.', 'Soon you will not see me.'],
  crest: ['My crest! Close enough.', 'Very noble.'], xbow: ['Got anything quieter?', 'Click. Thunk. Perfect.'],
  staff: ['This staff hums. I love it.', 'It chose me.'], greataxe: ['BIG axe.', 'Finally, a real one.'],
  dragon: ['Dragon-proof, you say?', 'Can I return it if I burn?'], hero: ['The one from the songs!', 'Destiny, at last.'],
  siege: ['This is for a castle.', 'I will need a cart.'],
  love: ['It is for a friend. Honestly.', 'Does it work on dragons?'], might: ['Now I lift the horse.', 'Tastes like boots. Good.'],
  feather: ['For jumping off towers.', 'Last time I used a blanket.'], ghost: ['Grandmother owes me answers.', 'Is that one behind you?'],
  luck: ['I feel lucky already.', 'Off to play dice.'], fire: ['No open flames near me.', 'My soup was cold.'],
  life: ['They said it was a myth!', 'See you in a hundred years.'],
  fang: ['It is singing to me.', 'So light. So quiet.'], thorn: ['Ow. I love it.', 'Does it need sunlight?'],
  grave: ['It winked at me.', 'Nobody will hug me now. Good.'], frost: ['My fingers are numb. Perfect.', 'Is this real ice?'],
  ember: ['It is WARM!', 'I will never need a campfire again.'], storm: ['My hair is standing up.', 'I felt thunder in it.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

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
    if (this.cur) a.fadeIn(0.2);
    a.play();
    if (this.cur && this.cur !== a) this.cur.fadeOut(0.2);
    this.cur = a;
    this.clip = name;
  }

  go(nav, { x, z, face }) {
    this.path = nav.path(this.pos, { x, z });
    this.goalFace = face;
  }

  move(dt, others, nav) {
    if (this.path.length) {
      const t = this.path[0], dx = t.x - this.pos.x, dz = t.z - this.pos.z, d = Math.hypot(dx, dz), step = WALK * (this.pace ?? 1) * dt;
      if (d <= step) {
        this.pos.x = t.x; this.pos.z = t.z;
        this.path.shift();
      } else {
        let vx = dx / d, vz = dz / d;
        for (const o of others) { // step aside for each other
          const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z, od = Math.hypot(ox, oz);
          if (o === this || od > 1.1 || od < 0.01) continue;
          const k = (1.1 - od) * 1.1;
          vx += (ox / od - oz / od) * k; vz += (oz / od + ox / od) * k;
        }
        const nx = this.pos.x + vx * step, nz = this.pos.z + vz * step;
        if (nav.free(nx, nz) && nav.clear({ x: nx, z: nz }, t)) { this.pos.x = nx; this.pos.z = nz; this.face = Math.atan2(vx, vz); }
        else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; this.face = Math.atan2(dx, dz); }
      }
      this.play('Walking_A', { speed: 1.2 });
    } else {
      if (this.clip === 'Walking_A') this.play('Idle_A');
      if (this.goalFace !== undefined) this.face = this.goalFace;
    }
    const r = this.obj.rotation;
    r.y += Math.atan2(Math.sin(this.face - r.y), Math.cos(this.face - r.y)) * Math.min(1, dt * 9);
    return !this.path.length;
  }

  hold(id) {
    const hand = this.obj.getObjectByName('handslotr');
    hand.clear();
    if (!id) return;
    const o = modelOf(id);
    if (ITEMS[id].cat === 'potion') o.position.y = -0.15;
    hand.add(o);
  }
}

// The cashier and the stocker. They wear colours no customer does.
function makeCashier(scene) {
  const p = new Person(scene, 'Mage');
  for (const n of ['Mage_Hat', 'Mage_Cape']) p.obj.getObjectByName(n).visible = false;
  dress(p.obj, 0.55, 0.8, 0.47);
  return p;
}
function makeStocker(scene) {
  const p = new Person(scene, 'Rogue');
  p.obj.getObjectByName('Rogue_Cape').visible = false;
  dress(p.obj, 0.25, 0.5, 0.1);
  const b = new Bucket();
  b.box(0.8, 0.5, 0.55, 0xb67a48, 0, 0, 0);
  for (const x of [-0.3, 0.3]) b.box(0.1, 0.54, 0.6, 0x8a5233, x, 0, 0);
  p.pace = 1.4;
  p.crate = new THREE.Group();
  b.build(p.crate);
  p.crate.position.set(0, 0.85, 0.62);
  p.crate.visible = false;
  p.obj.add(p.crate);
  return p;
}

export function makeSmith(scene) {
  const p = new Person(scene, 'Barbarian');
  p.obj.getObjectByName('Barbarian_BearHat').visible = false;
  dress(p.obj, 0.93, 1, 0.08);
  const b = new Bucket(), h = new THREE.Group();
  b.cyl(0.035, 0.035, 0.6, 0x8a5233, 0, 0.1, 0, 6);
  b.box(0.2, 0.2, 0.42, 0x6a6f82, 0, 0.42, 0);
  b.build(h);
  p.obj.getObjectByName('handslotr').add(h);
  return p;
}
// A hero stands out: their own colours and a ring of gold light at their feet.
export function makeHero(scene, k) {
  const p = new Person(scene, KINDS[k]);
  dress(p.obj, ...HEROES[k].dye);
  p.obj.scale.setScalar(1.15);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 28), new THREE.MeshBasicMaterial({ color: 0xffc64a, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -PI / 2;
  ring.position.y = 0.09;
  ring.name = 'ring';
  p.obj.add(ring);
  suitUp(p, k);
  return p;
}
// Put the hero's own set on them. Horns and hoods make them taller, so words float higher.
function suitUp(p, k) {
  if (!heroOf(k).armor) return;
  wear(p.obj, heroOf(k).armor.id);
  p.tall = 0.65;
}
// The treasure chest a winner carries home.
function giveChest(p) {
  const b = new Bucket(), g = new THREE.Group();
  b.box(0.85, 0.42, 0.55, 0x7a4526, 0, 0, 0);
  for (const x of [-0.3, 0.3]) b.box(0.1, 0.46, 0.6, 0xd9a93c, x, 0, 0);
  b.box(0.76, 0.1, 0.46, 0xffc83a, 0, 0.24, 0);
  for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.1, 0), i % 4 ? 0xffd455 : i % 3 ? 0xd8283c : 0x4aa3ff, -0.3 + (i % 5) * 0.15, 0.32 + (i % 3) * 0.05, i % 2 ? 0.1 : -0.1);
  b.box(0.85, 0.5, 0.1, 0x8a5233, 0, 0.5, -0.34, -0.35);
  b.build(g);
  g.position.set(0, 0.85, 0.62);
  p.obj.add(g);
}

export class Shop {
  // on: say, hush, pop, sale, stock, stuck, dayOver, heroAsks, heroHome, heroTale, heroGone, armorSold, clang
  constructor(scene, on) {
    Object.assign(this, { scene, on, people: [], open: false, time: 0 });
    this.keeper = new Person(scene, 'Ranger');
    for (const n of ['Ranger_Cape', 'Ranger_Quiver']) this.keeper.obj.getObjectByName(n).visible = false;
  }

  // Bring the crew in the room in line with who is hired.
  crew() {
    for (const [k, make] of [['cashier', makeCashier], ['stocker', makeStocker], ['smith', makeSmith]]) {
      if (S.staff[k] && !this[k]) this[k] = make(this.scene);
      if (!S.staff[k] && this[k]) { this.scene.remove(this[k].obj); this[k] = null; }
    }
  }

  setNav(nav) {
    this.nav = nav;
    this.crew();
    const c = S.furniture.find((f) => f.type === 'counter');
    if (!c) return;
    const at = (who, x) => {
      const p = toFloor(c, x, -0.35);
      who.pos.set(p.x, 0.4, p.z);
      who.face = who.obj.rotation.y = (c.rot * PI) / 2;
    };
    at(this.keeper, this.cashier ? 0.75 : 0);
    if (this.cashier) at(this.cashier, -0.75);
    if (this.smith) {
      const f = forgeOf(), p = f && toFloor(f, ...SMITH);
      this.smith.obj.visible = !!f;
      if (f) { this.smith.pos.set(p.x, 0, p.z); this.smith.face = this.smith.obj.rotation.y = (f.rot * PI) / 2; }
    }
    if (this.stocker) {
      const b = nav.backOk && nav.back, W = nav.room.w;
      this.home = b ? { x: W + b.w / 2 - 0.2, z: b.d / 2 + 0.4, face: -PI / 2 } : nav.quietSpot();
      this.rack = b && { x: W + b.w / 2 - 0.2, z: 1.6, face: PI };
      this.stocker.step = null;
      this.stocker.pos.set(this.home.x, 0, this.home.z);
      this.stocker.job = null;
      this.stocker.path = [];
      this.stocker.crate.visible = false;
    }
  }

  openDoors() {
    this.open = true;
    if (this.stocker) this.stocker.sayAt = 0;
    this.time = 0;
    this.next = 0.5;
    this.charm = charm();
    this.log = { revenue: 0, cost: 0, sold: {}, visitors: 0, lost: { price: 0, stock: 0, queue: 0 }, fame: 0, restocked: 0, loot: 0, gear: 0, armor: 0, search: S.searched ?? 0 };
    S.searched = 0;
    // heroes due home today, then maybe one who needs a backer
    const back = dueBack(), ask = asking();
    this.visits = back.map((lead, i) => {
      const { end, faller } = heroOf(lead).trip, party = partyOf(lead), home = end === 'lost' && party.length > 1 ? party.filter((m) => m !== faller) : party;
      return { k: home[0], lead, mates: home.slice(1), role: end === 'lost' && party.length > 1 ? 'grief' : end, at: 8 + i * 14 + Math.random() * 5 };
    });
    if (ask) this.visits.push({ k: ask, role: 'ask', at: back.length ? 14 + back.length * 14 : 10 + Math.random() * 12 });
    for (const rec of S.furniture) if (rec.sale && Math.random() < BUYER) this.visits.push({ role: 'buyer', rec, at: 12 + Math.random() * 55 });
    this.visits.sort((a, b) => a.at - b.at);
    this.asker = this.waiting = null;
    S.stats.opened++;
  }

  arrivalGap() {
    const pull = (1 + 0.22 * (level() - 1)) * (1 + SIGN.more * S.sign) * (1 + Math.min(120, this.charm) / 160 + Math.max(0, this.charm - 120) / 450) * (1 + heroPull()); // past 120, charm pulls in fewer
    return Math.max(1.6, ARRIVAL / pull) * (0.6 + Math.random() * 0.8);
  }

  // Someone rich has heard about the armor you have for sale.
  buyerVisit({ rec }) {
    const spot = S.furniture.includes(rec) && this.nav.stands.get(rec)?.[0];
    if (!spot) return;
    const p = new Person(this.scene, KINDS[pick([...ARMOR[rec.type].fans])]);
    Object.assign(p, { buyer: rec, bag: [], wait: 0, state: 'come' });
    p.pos.set(STREET_X, 0, DOOR.z);
    p.obj.rotation.y = p.face = PI / 2;
    this.people.push(p);
    p.go(this.nav, spot);
  }

  tickBuyer(p, there) {
    const rec = p.buyer;
    if (p.state === 'come' && there) {
      p.state = 'gaze';
      p.wait = 2.6;
      p.play('Idle_B');
      this.on.say(p, pick([`Is that… ${ARMOR[rec.type].name}?`, 'I rode two days to see this.', 'It is even better than they said.']), 2.6);
    } else if (p.state === 'gaze' && p.wait <= 0) {
      const price = priceOfArmor(rec), limit = worthOf(rec) * (0.85 + Math.random() * 0.5) * (1 + Math.min(0.25, this.charm / 500));
      if (!rec.sale || !S.furniture.includes(rec)) { this.on.say(p, 'Gone already? What a pity.', 3); this.leave(p); return; }
      if (price > limit) { this.on.say(p, `${price.toLocaleString('en-US')} gold? Beautiful, but no.`, 3.5); this.leave(p); return; }
      this.nav.stands.delete(rec);
      this.on.armorSold(p, rec, price);
      p.play('Jump_Full_Short', { once: true });
      p.state = 'joy';
      p.wait = 1.8;
    } else if (p.state === 'joy' && p.wait <= 0) this.leave(p);
  }

  // The blacksmith hammers away while there is something to make.
  hammer(dt) {
    const s = this.smith;
    if (!s) return;
    if (S.craft && forgeOf() && (s.beat = (s.beat ?? 1) - dt) <= 0) {
      s.beat = 1.9;
      s.hit = 0.5;
      s.play('Interact', { once: true });
    }
    if (s.hit > 0 && (s.hit -= dt) <= 0) this.on.clang();
    if (!S.craft) s.play('Idle_A');
    s.mixer.update(dt);
  }

  heroVisit({ k, role, lead = k, mates = [] }) {
    const gone = role === 'lost'; // a stranger brings the news
    const p = gone ? new Person(this.scene, KINDS.H) : makeHero(this.scene, k);
    Object.assign(p, { hero: k, lead, role, bag: [], wait: 0, state: 'come', pace: role === 'hurt' || role === 'grief' ? 0.55 : gone ? 0.8 : 1 });
    p.pos.set(STREET_X, 0, DOOR.z);
    p.obj.rotation.y = p.face = PI / 2;
    if (role === 'win') giveChest(p);
    const taken = this.people.filter((o) => o.hero).length;
    const at = this.nav.quietSpot(taken);
    this.people.push(p);
    p.go(this.nav, at);
    p.mates = mates.map((m, i) => {
      const q = makeHero(this.scene, m);
      Object.assign(q, { hero: m, role: 'mate', bag: [], wait: 0, state: 'come', pace: p.pace });
      q.pos.set(STREET_X - 1.3 * (i + 1), 0, DOOR.z + (i % 2 ? -0.5 : 0.5));
      q.obj.rotation.y = q.face = PI / 2;
      this.people.push(q);
      q.go(this.nav, this.nav.quietSpot(taken + i + 1));
      return q;
    });
  }

  // Customers stop and look when a hero walks in: the more famous, the more of them.
  notice(p) {
    const fame = Math.max(...[p, ...p.mates].map((q) => heroOf(q.hero).wins)) + (heroOf(p.hero).armor ? 2 : 0);
    const crowd = this.people.filter((q) => !q.hero && !q.buyer && q.pos.x > 0.3 && ['browse', 'look', 'queue', 'peek', 'sigh', 'leave'].includes(q.state))
      .sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))
      .slice(0, fame >= 6 ? 99 : 1 + Math.ceil(fame * 0.8));
    const name = nameOf(p.hero), lines = p.role === 'win' ? [`${name} made it!`, 'Look at that chest!', 'They’re back!', 'Hooray!']
      : p.role === 'hurt' || p.role === 'grief' ? ['Ouch.', 'Are you all right?', 'What happened out there?', 'Make way!']
        : fame >= 6 ? [`It’s ${name}! THE ${name}!`, 'I’m not crying. You are.', 'Can I touch the boots?', 'They sing about you!']
          : fame >= 3 ? [`Is that ${name}?`, 'I know that face!', 'I heard the stories.', 'Shh. Look.'] : ['Who’s that?', 'A hero? Here?', 'Good luck out there!'];
    crowd.forEach((q, i) => {
      q.gawk = 1.9 + Math.random() * 1.1;
      q.hail = p;
      if (p.role === 'win' || fame >= 6) { q.cheer = 0.2 + Math.random() * 0.5; }
      this.on.hush(q);
      if (i < 3) Object.assign(q, { gawk: 2 + i * 1.3, line2: lines[i % lines.length], say2: i * 1.3 }); // one after another
    });
    if (p.role === 'ask' && fame >= 3) this.on.famous(p);
  }

  tickHero(p, there) {
    if (p.role === 'mate') {
      if (p.state === 'come' && there) { p.state = 'stand'; p.play('Idle_B'); }
      return;
    }
    if (!p.seen && p.role !== 'lost' && p.pos.x > 0.3) { p.seen = true; this.notice(p); }
    if (p.state === 'come' && there) {
      if (p.role === 'ask') {
        p.state = 'stand';
        p.play('Idle_B');
        this.asker = p;
        p.wait = 9;
        this.on.heroAsks(p);
        return;
      }
      p.state = 'tell';
      p.wait = 2.6;
      if (p.role === 'win') p.play('Jump_Full_Short', { once: true });
      if (p.role === 'hurt' || p.role === 'grief') p.play('Hit_A', { once: true });
      this.on.heroHome(p);
    } else if (p.state === 'tell') {
      if (p.wait < 1.2 && p.clip !== 'Idle_A') p.play('Idle_A');
      if (p.wait <= 0) { this.goTogether(p); this.on.heroTale(p); }
    } else if (p.state === 'stand' && !this.open) this.sendAway(p, 'Another day, then.');
    else if (p.state === 'stand' && p.wait <= 0) { this.waiting = p.hero; this.sendAway(p, 'I’ll go round the back.'); } // to the war room
  }

  // A hero who is in the shop right now changes on the spot.
  suitUp(k) {
    for (const p of this.people) if (p.hero === k && p.role !== 'lost') suitUp(p, k);
  }

  sendAway(p, line) {
    if (p !== this.asker) return;
    this.asker = null;
    this.on.hush(p);
    this.on.say(p, line, 3);
    this.goTogether(p);
    this.on.heroGone(p);
  }

  goTogether(p) { for (const q of [p, ...p.mates]) if (this.people.includes(q)) this.leave(q); }

  // Off on an adventure planned without them asking: whoever is in the shop leaves, and nobody drops by later.
  joined(k) {
    if (this.waiting === k) { this.waiting = null; this.on.heroGone(); }
    const p = this.people.find((q) => q.hero === k && q.role === 'ask' && q.state !== 'leave');
    if (p === this.asker && p) this.sendAway(p, 'Wait for me!');
    else if (p) this.leave(p);
    if (this.visits) this.visits = this.visits.filter((v) => v.role !== 'ask' || v.k !== k);
  }

  arrive() {
    const kinds = Object.keys(KINDS).filter((k) => k !== this.lastKind);
    const kind = this.lastKind = pick(kinds);
    const p = new Person(this.scene, KINDS[kind]);
    Object.assign(p, { kind, bag: [], wait: 0, tries: 0 });
    p.pos.set(STREET_X, 0, DOOR.z);
    p.obj.rotation.y = p.face = PI / 2;
    this.people.push(p);
    this.log.visitors++;
    this.choose(p);
  }

  // Pick something they'd like, leaning toward what the news has them wanting.
  choose(p, inStockOnly = false) {
    const inStock = new Set(displays().flatMap((f) => f.items));
    const likes = Object.keys(ITEMS).filter((id) => unlocked(ITEMS[id]) && ITEMS[id].fans.includes(p.kind) && !p.bag.includes(id));
    // people know roughly what you sell: mostly things on show, sometimes not
    const pool = likes.flatMap((id) => {
      const n = inStock.has(id) ? 4 : inStockOnly ? 0 : 1;
      return Array(n * (wanted(id) ? 4 : 1)).fill(id);
    });
    const id = pick(pool);
    if (!id) {
      if (p.bag.length) return this.join(p);
      return this.giveUp(p, 'stock', likes.length ? 'Nothing for me here.' : 'I like the place. Nothing for me yet.', true);
    }
    const spots = S.furniture.filter((f) => f.items?.includes(id)).flatMap((f) => (this.nav.stands.get(f) ?? []).map((s) => ({ ...s, f })));
    if (!spots.length) return this.giveUp(p, 'stock', `No ${ITEMS[id].name.toLowerCase()}?`, true);
    const free = spots.filter((s) => !this.people.some((o) => o !== p && o.spot && Math.hypot(o.spot.x - s.x, o.spot.z - s.z) < 0.5));
    p.want = id;
    p.spot = pick(free.length ? free : spots);
    p.state = 'browse';
    p.go(this.nav, p.spot);
  }

  giveUp(p, why, line, stepIn = false) {
    if (!p.bag.length) this.log.lost[why]++;
    p.spot = null;
    if (stepIn && p.pos.x < 1) { // come inside, look round, then say so
      p.state = 'peek';
      p.line = line;
      p.go(this.nav, { x: 1.5, z: DOOR.z, face: PI / 2 });
      return;
    }
    this.on.say(p, line, 3.5);
    this.leave(p);
  }

  leave(p) {
    p.state = 'leave';
    p.spot = null;
    p.go(this.nav, { x: STREET_X, z: DOOR.z, face: -PI / 2 });
  }

  join(p) {
    p.spot = null;
    p.state = 'queue';
    p.place = -1;
    p.waited = 0;
    p.joined = this.ticket = (this.ticket ?? 0) + 1;
  }

  line() { return this.people.filter((p) => p.state === 'queue').sort((a, b) => a.joined - b.joined); }
  freeTill() { return this.nav.serve.findIndex((_, i) => !this.people.some((p) => p.till === i && (p.state === 'step' || p.state === 'pay'))); }
  clerk(i) { return i === 1 && this.cashier ? this.cashier : this.keeper; }

  // The display with the most gaps that something in the back can fill.
  needy() { return displays().filter((d) => gaps(d) && this.nav.stands.get(d)?.length).sort((a, b) => gaps(b) - gaps(a))[0]; }

  // Shelves are running low and there is nothing to bring: say so now and then.
  stuck(s) {
    const empty = displays().reduce((n, d) => n + d.items.filter((i) => !i).length, 0);
    if (!this.open || empty < 3 || this.time < (s.sayAt ?? 0)) return;
    const why = !this.rack ? 'blocked' : storeCount() ? 'kinds' : 'empty';
    this.on.say(s, { blocked: 'I can’t get into the stockroom!', kinds: 'Nothing in the back for these shelves!', empty: 'The stockroom is empty!' }[why], 4);
    if (!s.sayAt) this.on.stuck(why);
    s.sayAt = this.time + 18;
  }

  // The stocker's round: wait in the stockroom, load a crate at the rack, carry it to the emptiest display.
  stock(dt) {
    const s = this.stocker;
    if (!s) return;
    const there = s.move(dt, this.people, this.nav);
    s.wait = (s.wait ?? 0) - dt;
    if (!s.job && s.wait <= 0) {
      const f = this.needy();
      if (f && this.open && this.rack) {
        s.job = f;
        s.step = 'fetch';
        s.go(this.nav, this.rack);
      } else {
        s.wait = 0.5;
        if (!f || !this.rack) this.stuck(s);
      }
    } else if (s.step === 'fetch' && there) {
      s.step = 'pack';
      s.wait = 0.9;
      s.play('PickUp', { once: true });
    } else if (s.step === 'pack' && s.wait <= 0) {
      s.crate.visible = true;
      s.left = STAFF.stocker.carry[S.staff.stocker - 1];
      s.load?.removeFromParent();
      const id = nextFor(s.job, s.job.items.indexOf(null));
      if (id) { s.load = inCrate(id); s.load.position.y = -0.2; s.crate.add(s.load); }
      s.step = 'carry';
      const spots = this.nav.stands.get(s.job);
      if (spots?.length) s.go(this.nav, spots[0]);
    } else if (s.step === 'carry' && there) {
      s.step = 'fill';
      s.wait = 0.9;
      s.play('Interact', { once: true });
    } else if (s.step === 'fill' && s.wait <= 0) {
      const count = putOut([s.job], s.left);
      if (this.log) this.log.restocked += count;
      if (count) this.on.stock(s.job);
      s.left -= count;
      // on to the next gap with what is left in the crate, else back for more
      const next = this.needy();
      if (next && count && s.left > 0) {
        s.job = next;
        s.step = 'carry';
        s.go(this.nav, this.nav.stands.get(next)[0]);
        return;
      }
      s.crate.visible = false;
      s.step = s.job = null;
      if (!next) s.go(this.nav, this.home);
    }
    s.mixer.update(dt);
  }

  update(dt) {
    if (this.open) {
      this.time += dt;
      this.next -= dt;
      if (this.time >= DAY_LENGTH) this.closeDoors();
      if (this.open && this.visits[0]?.at <= this.time) { const v = this.visits.shift(); v.role === 'buyer' ? this.buyerVisit(v) : this.heroVisit(v); }
      if (this.open && this.next <= 0) {
        const r = room();
        if (this.people.filter((p) => p.state !== 'leave').length < (r.w * r.d) / 7) this.arrive();
        this.next = this.arrivalGap();
      }
    }
    for (const p of [...this.people]) this.tick(p, dt);
    for (const c of [this.keeper, this.cashier]) {
      if (!c) continue;
      if (c.busy > 0 && (c.busy -= dt) <= 0) c.play('Idle_A');
      c.mixer.update(dt);
    }
    this.stock(dt);
    this.hammer(dt);
    if (this.log && !this.open && !this.people.some((p) => p.state !== 'leave' || p.pos.x > -1)) {
      const log = this.log;
      this.log = null;
      this.on.dayOver(log);
    }
  }

  closeDoors() { this.open = false; }

  tick(p, dt) {
    if (p.gawk > 0) {
      p.gawk -= dt;
      p.face = Math.atan2(p.hail.pos.x - p.pos.x, p.hail.pos.z - p.pos.z);
      const r = p.obj.rotation;
      r.y += Math.atan2(Math.sin(p.face - r.y), Math.cos(p.face - r.y)) * Math.min(1, dt * 9);
      if (p.line2 && (p.say2 -= dt) <= 0) { this.on.say(p, p.line2, 1.25); p.line2 = null; }
      if (p.clip === 'Walking_A') p.play('Idle_A');
      if (p.cheer > 0 && (p.cheer -= dt) <= 0) p.play('Jump_Full_Short', { once: true });
      if (p.gawk <= 0) p.play('Idle_A');
      p.mixer.update(dt);
      return;
    }
    const there = p.move(dt, this.people, this.nav);
    p.wait -= dt;
    if (p.buyer && p.state !== 'leave') { this.tickBuyer(p, there); p.mixer.update(dt); return; }
    if (p.hero && p.state !== 'leave') { this.tickHero(p, there); p.mixer.update(dt); return; }
    if (p.state === 'peek' && there) {
      this.on.say(p, p.line, 3);
      p.state = 'sigh';
      p.wait = 1.6;
    } else if (p.state === 'sigh' && p.wait <= 0) this.leave(p);
    else if (p.state === 'browse' && there) {
      p.state = 'look';
      p.wait = 1 + Math.random() * 1.2;
      p.play('Idle_B');
    } else if (p.state === 'look' && p.wait <= 0) this.decide(p);
    else if (p.state === 'grab' && p.wait <= 0) {
      if (Math.random() < 0.22 + Math.min(0.28, this.charm / 400) && p.bag.length < 3) this.choose(p, true);
      else this.join(p);
    } else if (p.state === 'step' && there) {
      p.state = 'pay';
      p.wait = TILL.serve[S.till] * (this.clerk(p.till) === this.cashier ? STAFF.cashier.slow[S.staff.cashier - 1] : 1);
      p.play('Use_Item', { once: true });
      this.on.say(p, pick(LINES[p.bag[p.bag.length - 1]]), p.wait + 0.3);
    } else if (p.state === 'pay') {
      if (!p.paid && p.wait < 0.9) this.charge(p);
      if (p.wait <= 0) { this.on.hush(p); this.leave(p); }
    } else if (p.state === 'leave' && there) {
      if (p.hero) undress(p.obj);
      this.scene.remove(p.obj);
      p.mixer.stopAllAction();
      this.people.splice(this.people.indexOf(p), 1);
      return;
    }
    if (p.state === 'queue') {
      const i = this.line().indexOf(p), q = this.nav.queue;
      const at = Math.min(i, q.length - 1), till = i === 0 ? this.freeTill() : -1;
      if (till >= 0) {
        p.state = 'step';
        p.till = till;
        p.go(this.nav, this.nav.serve[till]);
      } else if (p.place !== at) { p.place = at; if (q[at]) p.go(this.nav, q[at]); }
      else if ((p.waited += dt) > PATIENCE) {
        for (const id of p.bag) this.putBack(id);
        p.bag = [];
        p.hold(null);
        this.giveUp(p, 'queue', 'This line is too slow!');
      }
    }
    p.mixer.update(dt);
  }

  decide(p) {
    const id = p.want, rec = p.spot.f, slot = rec.items?.indexOf(id) ?? -1;
    if (slot < 0) { // someone else took the last one
      if (p.tries++ < 2) return this.choose(p, true);
      return p.bag.length ? this.join(p) : this.giveUp(p, 'stock', 'Sold out already?');
    }
    const price = priceOf(id);
    const limit = ITEMS[id].base * (0.95 + Math.random() * 0.6) * (1 + Math.min(0.25, this.charm / 500)) * (wanted(id) ? NEWS_PAY : 1);
    if (price > limit) {
      if (p.bag.length) return this.join(p);
      return this.giveUp(p, 'price', `${price} gold? Too much!`);
    }
    rec.items[slot] = null;
    this.on.stock(rec);
    p.bag.push(id);
    p.hold(id);
    p.state = 'grab';
    p.play('Interact', { once: true });
    p.wait = clips.Interact.duration * 0.8;
    (p.paidPrices ??= []).push(price);
  }

  putBack(id) {
    for (const f of displays(ITEMS[id].cat)) {
      const i = f.items.indexOf(null);
      if (i >= 0) { f.items[i] = id; this.on.stock(f); return; }
    }
    noRoomFor(id);
  }

  charge(p) {
    p.paid = true;
    let total = 0;
    p.bag.forEach((id, i) => {
      total += p.paidPrices[i];
      this.log.cost += costOfSold(id);
      this.log.sold[id] = (this.log.sold[id] ?? 0) + 1;
      this.log.fame += Math.ceil(ITEMS[id].base / 12);
      S.fame += Math.ceil(ITEMS[id].base / 12);
    });
    this.log.revenue += total;
    S.gold += total;
    S.stats.sold += p.bag.length;
    const c = this.clerk(p.till);
    c.play('Interact', { once: true });
    c.busy = clips.Interact.duration;
    this.on.sale(p, total);
  }

  doorWanted() { return this.people.some((p) => Math.abs(p.pos.x) < 2 && p.path.length); }
}
