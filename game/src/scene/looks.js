// ClubScene methods: staff and celebrities in looks of their own, so you
// can tell who's who. Mixed into ClubScene (see ClubScene.js); `this` is
// the scene.
//
// They all wear EVERYONE_LOOK's drawings, recoloured like the guests
// (makeRepaint() in variety.js) and with a few things drawn on every frame
// (headphones, dark shades). The looks are LOOKS in config.js: bartenders in
// burgundy, the DJ in purple with headphones, bouncers in black with shades,
// each celebrity in their own colours. `people` gives a job several faces
// (skin and hair), so two bartenders aren't twins.
import { LOOKS } from '../config.js';
import { patronMetaOf } from '../assets.js';

// Where things sit on the white-suit guy's sheet (150 x 230 frames; his
// head barely moves between frames): measured from the drawings.
const HEAD = { suit01: {
  front: { ear: [112, 100], crown: [66, 32], eyes: [[29, 87, 24, 16], [66, 87, 33, 18]] },
  back: { ear: [102, 100], crown: [66, 36] },
} };

export class LooksMixin {
  // A look by name ('bartender:2', 'dj', 'bouncer:0', 'celeb:rico'): its
  // colours and what's drawn on it.
  lookDef(name) {
    const [job, who] = name.split(':');
    const def = job === 'celeb' ? LOOKS.celebs[who] : LOOKS[job];
    if (!def) return null;
    const person = def.people ? LOOKS.people[def.people[(Number(who) || 0) % def.people.length]] : def;
    return { skin: person.skin, hair: person.hair, cloth: [def.cloth], wears: def.wears || [] };
  }

  // The picture for a look (a texture key), painted when first worn; null
  // for characters that can't be repainted.
  lookTexture(name) {
    const character = this.everyoneLook();
    const def = character !== undefined && this.lookDef(name);
    const base = def && this.varietyBase(character);
    if (!base) return null;
    this.lookLive = this.lookLive || {};
    const live = this.lookLive[name];
    if (live && this.varietyLive && this.varietyLive[live]) return live;
    const key = this.makeRepaint(character, base, def, (g, row, x, y) => this.drawWears(g, def.wears, row, x, y));
    this.varietyLive[key].look = name; // not one guests may share
    this.lookLive[name] = key;
    return key;
  }

  // A look's standing picture, `head` for just the head and shoulders.
  // Paints only that one frame, so a card needn't make the whole sheet.
  lookPicture(name, head = false) {
    const character = this.everyoneLook();
    const def = character !== undefined && this.lookDef(name);
    const base = def && this.varietyBase(character);
    if (!base) return null;
    this.lookPictures = this.lookPictures || {};
    const id = `${name}|${head}`;
    if (this.lookPictures[id]) return this.lookPictures[id];
    const { W, H, meta } = base;
    const row = base.rows.find((r) => r.row === 'idle_front').r;
    const full = this.repaintCanvas(base, def, { x: 0, y: row * H, w: W, h: H });
    this.drawWears(full.getContext('2d'), def.wears, 'idle_front', 0, 0);
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (head) {
      const side = meta.standingHeight * 0.62;
      const top = meta.originY * H - meta.standingHeight - side * 0.04;
      c.width = c.height = 128;
      g.drawImage(full, meta.originX * W - side / 2, top, side, side, 0, 0, 128, 128);
    } else {
      c.width = W; c.height = H;
      g.drawImage(full, 0, 0);
    }
    this.lookPictures[id] = c.toDataURL();
    return this.lookPictures[id];
  }

  // Which face a new member of staff gets: one nobody in that job has yet.
  freeLook(job) {
    const used = new Set();
    for (const rec of new Set(Object.values(this.placed || {}))) if (rec.staff?.container?.lookName) used.add(rec.staff.container.lookName);
    for (const g of this.guards || []) if (g.container.lookName) used.add(g.container.lookName);
    const n = LOOKS[job].people.length;
    for (let i = 0; i < n; i++) if (!used.has(`${job}:${i}`)) return `${job}:${i}`;
    return `${job}:${used.size % n}`;
  }

  // Draws headphones or shades on one frame whose top left is (x, y).
  drawWears(g, wears, row, x, y) {
    const head = HEAD.suit01[row.endsWith('_front') ? 'front' : 'back'];
    if (!wears.length) return;
    g.save();
    g.translate(x, y);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (wears.includes('shades') && head.eyes) {
      const [a, b] = head.eyes;
      g.strokeStyle = '#08080c'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(a[0] + a[2], a[1] + 4); g.lineTo(b[0], b[1] + 4);
      g.moveTo(b[0] + b[2], b[1] + 4); g.lineTo(head.ear[0] - 4, head.ear[1] - 6); g.stroke();
      for (const [lx, ly, w, h] of [a, b]) {
        const lens = g.createLinearGradient(0, ly, 0, ly + h);
        lens.addColorStop(0, '#3a3f52'); lens.addColorStop(1, '#0b0c12');
        g.fillStyle = lens;
        g.beginPath(); g.roundRect(lx, ly, w, h, [3, 3, 8, 8]); g.fill();
        g.lineWidth = 2.5; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(lx + 5, ly + h - 6); g.lineTo(lx + 10, ly + 4); g.stroke();
        g.strokeStyle = '#08080c';
      }
    }
    if (wears.includes('headphones')) {
      const [ex, ey] = head.ear;
      const [cx, cy] = head.crown;
      const band = () => { g.beginPath(); g.moveTo(ex + 1, ey - 8); g.bezierCurveTo(ex + 6, ey - 48, cx + 34, cy - 6, cx, cy); };
      g.strokeStyle = '#0c0a14'; g.lineWidth = 9; band(); g.stroke();
      g.strokeStyle = '#e9ecf5'; g.lineWidth = 4.5; band(); g.stroke();
      g.fillStyle = '#0c0a14'; g.beginPath(); g.ellipse(ex, ey, 12, 15, 0, 0, 7); g.fill();
      g.fillStyle = '#2ee6ff'; g.beginPath(); g.ellipse(ex + 0.5, ey, 9, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#14202e'; g.beginPath(); g.ellipse(ex + 1, ey, 6, 9, 0, 0, 7); g.fill();
    }
    g.restore();
  }
}
