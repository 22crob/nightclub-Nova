// Regulars: the people your club remembers. Some guests who had a good night
// (and anyone a club life scene was about, clubLife.js) are kept: their
// name, face and colours, their usual drink, how often they've been, their
// friends, who they're with, and what has happened to them here. They come
// back on later nights, greet each other, make friends, fall for each other,
// get engaged and marry. The Regulars book (#peopleBox) shows them all and
// what's been going on. Saved as `regulars` and `diary`; settings in
// REGULARS in config.js.
// Mixed into ClubScene (see ClubScene.js); `this` is the scene.
import { CUTOUT_PATRONS } from '../assets.js';
import { CHARACTER_DISPLAY_HEIGHT, DRINKS, GUEST_TYPES, REGULARS, TEST_MODE } from '../config.js';
import { SFX } from '../sfx.js';
import { randRange } from '../util.js';

const first = (name) => String(name || 'Someone').split(' ')[0];
const lookName = (character) => Object.keys(CUTOUT_PATRONS).find((k) => CUTOUT_PATRONS[k] === character);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

export class RegularsMixin {
  setupRegulars() {
    this.regulars = this.regulars || [];
    this.diary = this.diary || [];
    this.regularAt = {}; // id: when they may come again (not saved)
    this.regularComing = {}; // id: on their way or in line, until this time
    this.regularTex = {}; // id: the repaint they're wearing
    const box = document.getElementById('peopleBox');
    document.getElementById('peopleTab')?.addEventListener('click', () => { SFX.unlock(); this.openPeople(); });
    document.getElementById('peopleClose')?.addEventListener('click', () => box.classList.remove('open'));
    this.time.addEvent({ delay: 1000, loop: true, callback: () => { if (box?.classList.contains('open')) this.renderPeople(); } });
    this.updatePeopleTab();
  }

  // What a save holds, checked (a save code can be edited by hand).
  loadRegulars(list, diary) {
    const ids = new Set();
    this.regulars = (Array.isArray(list) ? list : []).filter((r) => r && Number.isInteger(r.id) && !ids.has(r.id) && ids.add(r.id)
      && typeof r.name === 'string' && r.look in CUTOUT_PATRONS).slice(0, REGULARS.max).map((r) => ({
      id: r.id, name: str(r.name, 40), look: r.look, colours: this.checkColours(r.colours), kind: str(r.kind, 20), drink: str(r.drink, 20) || null,
      visits: Math.max(1, Math.floor(Number(r.visits)) || 1),
      friends: (Array.isArray(r.friends) ? r.friends : []).filter(Number.isInteger),
      partner: Number.isInteger(r.partner) ? r.partner : null, status: str(r.status, 12) || null, together: Math.floor(Number(r.together)) || 0,
      story: (Array.isArray(r.story) ? r.story : []).map((t) => str(t, 160)).filter(Boolean).slice(-REGULARS.storyLines),
    }));
    // Friends and partners who aren't there any more, or don't agree.
    for (const r of this.regulars) {
      r.friends = r.friends.filter((id) => ids.has(id) && id !== r.id);
      const other = this.regularById(r.partner);
      if (!other || other === r || other.partner !== r.id) { r.partner = null; r.status = null; }
    }
    this.diary = (Array.isArray(diary) ? diary : []).map((t) => str(t, 160)).filter(Boolean).slice(-REGULARS.diaryLines);
  }

  checkColours(c) {
    if (!c || typeof c !== 'object') return null;
    const rgb = (v) => (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)) ? v : null);
    const hair = Array.isArray(c.hair) && c.hair.length === 3 && c.hair.every(rgb) ? c.hair : null;
    return { skin: rgb(c.skin), cloth: (Array.isArray(c.cloth) ? c.cloth : []).map(rgb), hair };
  }

  regularById(id) {
    return id == null ? undefined : (this.regulars || []).find((r) => r.id === id);
  }

  regularOf(patron) {
    return patron ? this.regularById(patron.regular) : undefined;
  }

  // The guest who is this regular, if they're in the club.
  regularInside(id) {
    return this.patrons.find((p) => p.regular === id && !p.gone && !p.leaving);
  }

  // Remembers a guest from now on; null when there's no room for another.
  makeRegular(patron, why) {
    const known = this.regularOf(patron);
    if (known) return known;
    if (!patron || patron.celeb || patron.troublemaker) return null;
    const look = lookName(patron.container.patronCharacter);
    if (!look) return null;
    if (this.regulars.length >= REGULARS.max) {
      // The one with the least of a story makes room.
      const spare = this.regulars.filter((r) => !r.partner && !this.regularInside(r.id) && !this.regularIsComing(r.id))
        .sort((a, b) => a.visits + a.friends.length * 3 - b.visits - b.friends.length * 3)[0];
      if (!spare) return null;
      this.regulars = this.regulars.filter((r) => r !== spare);
      for (const r of this.regulars) r.friends = r.friends.filter((id) => id !== spare.id);
    }
    const tex = patron.container.patronTex;
    const live = this.varietyLive && this.varietyLive[tex];
    // No two regulars share a first name, so you can tell who's who.
    for (let i = 0; i < 20 && this.regulars.some((r) => first(r.name) === first(patron.name)); i++) patron.name = this.guestName(patron.container.patronCharacter);
    const rec = {
      id: this.regulars.reduce((m, r) => Math.max(m, r.id), 0) + 1,
      name: patron.name, look, colours: (live && live.colours) || null, kind: patron.type?.key || '', drink: patron.lastDrink || null,
      visits: 1, friends: [], partner: null, status: null, together: 0, story: [],
    };
    this.regulars.push(rec);
    patron.regular = rec.id;
    if (live) { live.look = 'regular'; this.regularTex[rec.id] = tex; } // theirs alone from now on
    if (why) this.tellStory(rec, why);
    this.updatePeopleTab();
    return rec;
  }

  // Something happened to a regular: a line in their story.
  tellStory(rec, text) {
    if (!rec || rec.story[rec.story.length - 1] === text) return;
    rec.story = [...rec.story, text].slice(-REGULARS.storyLines);
  }

  // Something happened in the club: a line in the book's diary.
  noteDiary(text) {
    this.diary = [...(this.diary || []), text].slice(-REGULARS.diaryLines);
    this.updatePeopleTab(true);
  }

  // --- Coming back ------------------------------------------------------------

  regularIsComing(id) {
    return (this.regularComing[id] || 0) > this.time.now;
  }

  // Asked by each arrival in the street: a regular back for another night,
  // or null (a stranger).
  regularDropIn() {
    const now = this.time.now;
    if (!this.regulars?.length) return null;
    if (this.streetQueue && this.streetQueue.length >= this.streetSpots().len) return null; // no room in line: next time
    // Whoever came with someone, but found the line full, is first.
    const late = this.regularNext;
    this.regularNext = null;
    if (late && this.regularById(late) && this.regularAway(late)) return { regular: late };
    if (Math.random() > REGULARS.share) return null;
    const about = this.regulars.filter((r) => this.regularInside(r.id) || this.regularIsComing(r.id)).length;
    if (about >= Math.max(2, Math.min(REGULARS.maxInside, Math.floor(this.patronCapacity() * REGULARS.maxShare)))) return null;
    const free = this.regulars.filter((r) => this.regularAway(r.id) && now >= (this.regularAt[r.id] || 0));
    if (!free.length) return null;
    return { regular: free[Math.floor(Math.random() * free.length)].id };
  }

  regularAway(id) {
    return !this.patrons.some((p) => p.regular === id) && !this.regularIsComing(id);
  }

  // A regular joins the line outside (see streetArrival()); whoever they're
  // with comes along.
  regularOnTheWay(id) {
    this.regularComing[id] = this.time.now + REGULARS.comingMs;
    const rec = this.regularById(id);
    if (!rec || !rec.partner || !this.regularAway(rec.partner)) return;
    if (this.streetQueue.length < this.streetSpots().len) this.streetArrival(false, { regular: rec.partner });
    else this.regularNext = rec.partner;
  }

  // Their look and colours: { character, tex }.
  regularLook(id) {
    const rec = this.regularById(id);
    if (!rec) return { character: undefined, tex: true };
    const character = CUTOUT_PATRONS[rec.look];
    const live = this.regularTex[id];
    if (live && this.varietyLive && this.varietyLive[live]) return { character, tex: live };
    const base = rec.colours && this.varietyBase(character);
    if (!base) return { character, tex: `patron_${character}` };
    const tex = this.makeRepaint(character, base, rec.colours);
    this.varietyLive[tex].look = 'regular'; // not one strangers share (variety.js)
    this.regularTex[id] = tex;
    return { character, tex };
  }

  // A regular has walked in (see trySpawnPatron()).
  regularArrives(patron, id) {
    delete this.regularComing[id];
    const rec = this.regularById(id);
    if (!rec) return;
    patron.regular = id;
    patron.name = rec.name;
    const type = GUEST_TYPES.find((t) => t.key === rec.kind);
    if (type) { patron.type = type; patron.troublemaker = false; }
    rec.visits += 1;
    const c = patron.container;
    this.time.delayedCall(700, () => { if (c.active && c.visible) this.floatName(patron, `${first(rec.name)}'s back!`); });
    if (REGULARS.milestones.includes(rec.visits)) {
      this.tellStory(rec, `Came for night number ${rec.visits}`);
      this.noteDiary(`⭐ ${rec.name} is here for the ${rec.visits}th time`);
    }
    const mate = rec.partner && this.regularInside(rec.partner);
    if (mate) this.coupleInside(patron, mate);
    else {
      const pal = rec.friends.map((f) => this.regularInside(f)).find(Boolean);
      if (pal) this.time.delayedCall(1800, () => {
        if (patron.gone || pal.gone) return;
        this.floatName(pal, `${first(rec.name)}!!`);
        this.popReaction(pal, 'happy', 0);
        this.popReaction(patron, 'happy', 500);
        pal.mood = Math.min(100, pal.mood + 5);
      });
    }
    this.updatePeopleTab();
  }

  // Both halves of a couple are in: a night together; an engaged couple is
  // married after a couple of them.
  coupleInside(a, b) {
    const ra = this.regularOf(a), rb = this.regularOf(b);
    if (!ra || !rb) return;
    ra.together = rb.together = Math.max(ra.together, rb.together) + 1;
    b.despawnAt = a.despawnAt = Math.max(a.despawnAt, b.despawnAt); // they'll go home together
    if (ra.status !== 'engaged' || ra.together < REGULARS.nightsToMarry) return;
    ra.status = rb.status = 'married';
    this.tellStory(ra, `Married ${first(rb.name)}`);
    this.tellStory(rb, `Married ${first(ra.name)}`);
    this.noteDiary(`💒 ${first(ra.name)} and ${first(rb.name)} got married!`);
    this.time.delayedCall(3500, () => {
      if (a.gone || b.gone) return;
      this.showToast(`💒 Just married: ${first(ra.name)} and ${first(rb.name)}!`, 6000);
      for (const p of [a, b]) { this.confettiAt(p.container.x, p.container.y, 14); this.heartsOver(p, 3); p.mood = 100; }
      this.cheerAround(a, 5);
    });
  }

  // A gold name floating over someone.
  floatName(patron, text) {
    const c = patron.container;
    if (c.active && c.visible) this.floatText(c.x, c.y - CHARACTER_DISPLAY_HEIGHT * 0.95, text, '#ffd97a');
  }

  // --- What happens to them ----------------------------------------------------

  // Two guests had a chat (see chatArrive()): two regulars become friends
  // after a couple of them.
  regularsChatted(a, b) {
    const ra = this.regularOf(a), rb = this.regularOf(b);
    if (!ra || !rb || ra.partner === rb.id || ra.friends.includes(rb.id)) return;
    this.regularChats = this.regularChats || {};
    const key = [ra.id, rb.id].sort((x, y) => x - y).join('-');
    this.regularChats[key] = (this.regularChats[key] || 0) + 1;
    if (this.regularChats[key] >= REGULARS.chatsToFriends) this.makeFriends(ra, rb);
  }

  makeFriends(ra, rb) {
    if (!ra || !rb || ra === rb || ra.friends.includes(rb.id)) return;
    ra.friends.push(rb.id);
    rb.friends.push(ra.id);
    this.tellStory(ra, `Made friends with ${first(rb.name)}`);
    this.tellStory(rb, `Made friends with ${first(ra.name)}`);
    this.noteDiary(`🤝 ${first(ra.name)} and ${first(rb.name)} are friends now`);
  }

  makeCouple(ra, rb, status = 'dating') {
    if (!ra || !rb || ra === rb) return;
    ra.partner = rb.id; rb.partner = ra.id;
    ra.status = rb.status = status;
    ra.together = rb.together = status === 'dating' ? 1 : 0; // counted again toward the wedding
    ra.friends = ra.friends.filter((id) => id !== rb.id);
    rb.friends = rb.friends.filter((id) => id !== ra.id);
  }

  breakUp(ra, rb) {
    for (const r of [ra, rb]) if (r) { r.partner = null; r.status = null; r.together = 0; }
  }

  // A guest goes home: a regular is away for a while; a stranger who loved
  // it may be one from now on.
  regularLeaves(patron) {
    let rec = this.regularOf(patron);
    if (!rec && !patron.stormedOut && !patron.ejected && patron.mood >= REGULARS.minMood
      && this.regulars.length < Math.min(REGULARS.max, REGULARS.base + this.levelInfo().level * REGULARS.perLevel) && Math.random() < REGULARS.joinChance) {
      rec = this.makeRegular(patron, 'Had a great first night here');
    }
    if (!rec) return;
    if (patron.lastDrink && !rec.drink) rec.drink = patron.lastDrink;
    if (patron.ejected) this.tellStory(rec, 'Got thrown out after a fight');
    else if (patron.stormedOut) this.tellStory(rec, 'Stormed out in a huff');
    this.regularAt[rec.id] = this.time.now + randRange(...REGULARS.awayMs) * (TEST_MODE ? REGULARS.testHurry : 1) * (patron.stormedOut || patron.ejected ? 2 : 1);
    this.updatePeopleTab();
  }

  // 'dating Maya', 'engaged to Maya'... or ''.
  regularLove(rec) {
    const other = this.regularById(rec.partner);
    if (!other) return '';
    return { dating: '💕 Dating', engaged: '💍 Engaged to', married: '💒 Married to' }[rec.status || 'dating'] + ` ${first(other.name)}`;
  }

  // Lines for the guest card: who they are to the club.
  regularNote(patron) {
    const rec = this.regularOf(patron);
    if (!rec) return '';
    const drink = rec.drink && DRINKS.find((d) => d.key === rec.drink);
    return [this.regularLove(rec), drink && `Usual: ${drink.name}`, rec.story[rec.story.length - 1]].filter(Boolean).join(' · ');
  }

  // --- The book -----------------------------------------------------------------

  updatePeopleTab(news) {
    const tab = document.getElementById('peopleTab');
    if (!tab) return;
    const n = (this.regulars || []).length;
    tab.style.display = n || (this.diary || []).length ? '' : 'none';
    if (news) tab.classList.add('news');
  }

  openPeople() {
    document.getElementById('peopleTab')?.classList.remove('news');
    const list = document.getElementById('peopleList');
    if (list) list.dataset.key = '';
    this.renderPeople();
    document.getElementById('peopleBox')?.classList.add('open');
  }

  renderPeople() {
    const list = document.getElementById('peopleList');
    const diary = document.getElementById('peopleDiary');
    if (!list || !diary) return;
    const inside = (r) => !!this.regularInside(r.id);
    const rows = [...this.regulars].sort((a, b) => inside(b) - inside(a) || b.visits - a.visits);
    const key = JSON.stringify([rows.map((r) => [r.id, inside(r), r.visits, r.partner, r.status, r.drink, r.friends, r.story]), this.diary]);
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    diary.innerHTML = '';
    for (const line of [...this.diary].reverse()) {
      const el = document.createElement('div');
      el.textContent = line;
      diary.appendChild(el);
    }
    diary.style.display = this.diary.length ? '' : 'none';
    list.innerHTML = '';
    const add = (parent, cls, text) => { const el = document.createElement('div'); el.className = cls; el.textContent = text; parent.appendChild(el); return el; };
    if (!rows.length) add(list, 'peopleEmpty', 'Nobody yet. Guests who love it here will start coming back.');
    for (const r of rows) {
      const row = add(list, 'personRow', '');
      const face = add(row, 'personFace', '');
      const url = this.regularFace(r);
      if (url) face.style.backgroundImage = `url(${url})`;
      const text = add(row, 'personText', '');
      const top = add(text, 'personName', r.name);
      if (inside(r)) add(top, 'personHere', 'Here now');
      const drink = r.drink && DRINKS.find((d) => d.key === r.drink);
      const pals = r.friends.map((id) => this.regularById(id)).filter(Boolean).map((f) => first(f.name));
      add(text, 'personFacts', [`${r.visits} night${r.visits === 1 ? '' : 's'}`, this.regularLove(r), pals.length && `Friends with ${pals.join(', ')}`, drink && `Usual: ${drink.name}`].filter(Boolean).join(' · '));
      for (const line of r.story.slice(-3).reverse()) add(text, 'personStory', line);
      if (inside(r)) {
        row.classList.add('here');
        row.addEventListener('click', () => {
          const p = this.regularInside(r.id);
          if (!p) return;
          document.getElementById('peopleBox').classList.remove('open');
          this.showInTheRoom(p);
        });
      }
    }
  }

  // Their head and shoulders in their own colours.
  regularFace(r) {
    this.regularFaces = this.regularFaces || {};
    if (this.regularFaces[r.id]) return this.regularFaces[r.id];
    const base = this.varietyBase(CUTOUT_PATRONS[r.look]);
    if (!base) return null;
    const { W, H, meta } = base;
    const row = base.rows.find((x) => x.row === 'idle_front').r;
    const full = this.repaintCanvas(base, r.colours || {}, { x: 0, y: row * H, w: W, h: H });
    const c = document.createElement('canvas');
    c.width = c.height = 112;
    const side = meta.standingHeight * 0.62;
    c.getContext('2d').drawImage(full, meta.originX * W - side / 2, meta.originY * H - meta.standingHeight - side * 0.04, side, side, 0, 0, 112, 112);
    this.regularFaces[r.id] = c.toDataURL();
    return this.regularFaces[r.id];
  }

  // Brings someone to the middle of the screen and opens their card.
  showInTheRoom(patron) {
    const z = this.world.scaleX;
    this.tweens.add({ targets: this.world, x: this.scale.width / 2 - patron.container.x * z, y: this.scale.height / 2 - patron.container.y * z, duration: 450, ease: 'Sine.easeInOut' });
    this.openInfoCard('guest', patron);
  }
}
