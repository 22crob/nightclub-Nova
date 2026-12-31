// Shared tuning constants: tile geometry, grid size, patron behaviour,
// save keys. Everything here is plain data with no Phaser dependency.

// Tiles are 48x24 px (2:1 iso). They were 64x32; the grid was made finer to
// match Nightclub City, where furniture fills more, smaller tiles. Props,
// characters, walls and text kept their size on screen; only the grid got
// finer (the art pipeline renders models MODEL_SCALE bigger in tiles, see
// art/blender/iso_rig.py). Must match TILE_W there.
export const TILE_W = 48;
export const TILE_H = 24;
// Any prop/patron dimension that used to be a fixed pixel number (rather
// than a formula already built on TILE_W, like the DJ booth's displayWidth)
// gets multiplied by this instead, so the whole game shrinks/grows together
// if TILE_W is ever tuned again. 96 is the original tile width those fixed
// numbers were tuned against.
export const PROP_SCALE = 64 / 96; // fixed: sizes in pixels didn't change with the finer grid
// Fallback-box dimensions for a rotatable prop whose sprites failed to load
// (see drawFallbackBox()) — pulled out to a shared constant so
// rotatePlacedProp() can re-anchor that same box/label after a rotation
// without its geometry drifting out of sync with drawFallbackBox() itself.
export const FALLBACK_PROP_WIDTH = TILE_W * 0.7;
export const FALLBACK_PROP_HEIGHT = 40 * PROP_SCALE;
// The club's floor starts at BASE_GRID_SIZE x BASE_GRID_SIZE and grows a
// row at a time (EXPANSION in catalog.js, expandClub() in world.js) into
// this.gridW x this.gridH, saved with the club.
export const BASE_GRID_SIZE = 10; // a small room to start, like Nightclub City's; expand to grow

// A new club opens with its DJ booth and a staffed Starter Bar already in
// place (see placeStarterLayout()); this buys the first dance floor and more.
export const STARTING_CASH = 700;

// Room shell, modelled on the reference game's rooms: thick light-grey
// concrete walls with pale top caps, a raised floor slab with dark front
// edges, and a tiled sidewalk outside. Walls are about 1.3x a patron.
export const WALL_HEIGHT = 118; // px: about 1.7 guests tall, like Nightclub City (October 2026: 104 with bigger guests; 128 felt too tall then)
// Wall decorations (scene/wallDecor.js): drawn this much bigger than their
// render (the owner found them small), but never taller than the wall less
// `margin` px; hung at one of three heights the player picks (`levels`).
// Pieces can share a wall section at different heights if they overlap by
// no more than `stackSlack` px on the wall.
export const WALL_DECOR = { scale: 1.4, margin: 6, stackSlack: 3, levels: ['low', 'mid', 'high'], labels: { low: 'Low', mid: 'Middle', high: 'High' } };
export const WALL_THICKNESS = 0.4; // in tiles
export const WALL_BASEBOARD = 5;
export const DOOR_HEIGHT = 90; // px: a little taller than a guest
export const FLOOR_SLAB_DEPTH = 10; // px from the floor down to the sidewalk
export const ROOM_COLORS = {
  wallRight: 0x9a9aa3,
  wallLeft: 0x83838d,
  wallEnd: 0x6d6d77,
  baseboard: 0x4a4a52,
  corner: 0x6a6a74,
  cap: 0xdcdce2,
  capEdge: 0x8c8c96,
  slabRight: 0x2c2c33,
  slabLeft: 0x1f1f25,
  slabEdge: 0x3c3c45,
  lot: 0x111016, // the empty lot the club can still grow into (world.js drawEmptyLot())
  lotGrid: 0x26242e,
  lotEdge: 0x4a4856,
};
// The street outside at night (see scene/street.js). Distances are in tiles
// out from the walls. The line stands lineOut tiles out from the left wall,
// from the door toward the front, where the wall hides about the bottom half
// of each person (like Nightclub City's line).
// Moving spotlights (createSweepBeams() in lighting.js): each lamp's lens
// and the spot on the floor its beam circles round, in the model's own units
// (art/blender/decor_batch2.py, front facing -Y); how far and how fast the
// spot wanders, the beam's width where it lands and its floor pool.
export const TRUSS_BEAMS = {
  truss: {
    lamps: [
      { lens: [-0.6, -0.14, 1.8], aim: [-0.6, -1.7], color: 0xff5ab8 },
      { lens: [0.6, -0.14, 1.8], aim: [0.6, -1.7], color: 0x5aa8ff },
    ],
    sweep: [0.9, 0.8], speed: [0.5, 0.75], width: 50, pool: [64, 32], beamAlpha: 0.75, poolAlpha: 0.55,
  },
};

// Live aquariums (tankFx.js): for each tank, its water as a box in the
// model's own units (as in art/blender/decor_batch2.py, front glass at y0),
// how many fish swim in it and their colours, and bubbles in a few streams.
// Heights (z) of the cabinet, hex, long, jelly and arch tanks include the
// stretch they're built with (SCALE in art/blender/build_decor.py).
// The future batch's holograms (scene/holoFx.js): each projector's lens in
// its model's own units (art/blender/decor_batch4.py), the colour, and how
// big and how high above the lens the hologram floats.
export const HOLO = {
  dancer: { kind: 'dancer', at: [0, 0, 0.15], color: 0x7af0ff, height: 1.9, lift: 0.02, look: 'suit01' },
  globe: { kind: 'globe', at: [0, 0, 0.95], color: 0x5ee8ff, r: 0.36, above: 0.12 },
  rings: { kind: 'rings', at: [0, 0, 0.37], color: 0xc28aff, r: 0.4, above: 0.25 },
  logo: { kind: 'logo', at: [0, 0, 0.33], color: 0xff6ad8, size: 0.95, above: 0.35 },
  orb: { kind: 'orb', at: [0, 0, 0.98], color: 0xd49aff, r: 0.32, arcs: 4 },
  lasers: { kind: 'lasers', from: [-0.83, 0], to: [0.83, 0], heights: [0.45, 0.8, 1.15, 1.5], colors: [0xff2a4a, 0xff3ad8, 0x3ae0ff, 0x7a3aff] },
};

export const TANKS = {
  cabinet: {
    glass: { x0: -0.69, x1: 0.69, y0: -0.27, y1: 0.27, z0: 0.7, z1: 1.68 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.66, x1: 0.66, y0: -0.2, y1: -0.02, z0: 0.784, z1: 1.652 },
    swim: [0.952, 1.372], // the heights fish keep to, clear of the gravel and the lid
    fish: 5, fishScale: 0.8, colors: [0xff8a1f, 0xffe03a, 0xff4a8a, 0x5af0ff], bubbles: 6, streams: 2,
  },
  // `allSides`: glass all round, so they show from every side.
  tube: {
    glass: { x0: -0.2, x1: 0.2, y0: -0.2, y1: 0.2, z0: 0.36, z1: 1.75 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.17, x1: 0.17, y0: -0.13, y1: 0.0, z0: 0.4, z1: 1.72 }, swim: [0.6, 1.45], allSides: true,
    fish: 3, fishScale: 0.75, colors: [0xffe03a, 0xff8a1f, 0xff4a8a], bubbles: 5, streams: 2,
  },
  hex: {
    glass: { x0: -0.27, x1: 0.27, y0: -0.27, y1: 0.27, z0: 0.648, z1: 1.688 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.24, x1: 0.24, y0: -0.18, y1: -0.02, z0: 0.729, z1: 1.661 }, swim: [0.918, 1.404], allSides: true,
    fish: 3, fishScale: 0.75, colors: [0xff4a8a, 0xffe03a, 0x5af0ff], bubbles: 4, streams: 2,
  },
  long: {
    glass: { x0: -1.04, x1: 1.04, y0: -0.21, y1: 0.21, z0: 0.51, z1: 1.462 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -1.0, x1: 1.0, y0: -0.18, y1: -0.02, z0: 0.612, z1: 1.462 }, swim: [0.782, 1.19],
    fish: 7, fishScale: 0.8, colors: [0xff8a1f, 0xffe03a, 0xff4a8a, 0x5af0ff, 0x8aff6a], bubbles: 6, streams: 3,
  },
  // Jellyfish bob up and down as they drift.
  jelly: {
    glass: { x0: -0.6, x1: 0.6, y0: -0.24, y1: 0.24, z0: 0.256, z1: 1.6 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.5, x1: 0.5, y0: -0.16, y1: 0.04, z0: 0.352, z1: 1.6 }, swim: [0.672, 1.184], allSides: true, jelly: true,
    fish: 5, fishScale: 0.9, colors: [0xff7ae0, 0xc07aff, 0x7ae0ff], bubbles: 4, streams: 2,
  },
  arch: {
    glass: { x0: -0.57, x1: 0.57, y0: -0.19, y1: 0.19, z0: 0.256, z1: 1.6 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.54, x1: 0.54, y0: -0.16, y1: 0.0, z0: 0.352, z1: 1.6 }, swim: [0.64, 1.408], allSides: true,
    fish: 5, fishScale: 0.8, colors: [0xff8a1f, 0xffe03a, 0xff4a8a, 0x5af0ff], bubbles: 5, streams: 2,
  },
  // The older Aquarium, built 1.25 times taller (heights here include that).
  aquarium: {
    glass: { x0: -0.39, x1: 0.39, y0: -0.37, y1: 0.37, z0: 0.73, z1: 2.1 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.38, x1: 0.38, y0: -0.32, y1: -0.1, z0: 0.86, z1: 2.08 }, swim: [1.1, 1.8],
    fish: 3, fishScale: 1.0, colors: [0xff8a1f, 0xffe03a, 0xff8a1f], bubbles: 4, streams: 1,
  },
  // Bubbles only (the liquid tanks are glass cylinders in one casing).
  liquid: {
    glass: { x0: -0.3, x1: 0.3, y0: -0.3, y1: 0.3, z0: 0.3, z1: 1.72 }, // the liquid as seen through the glass: bubbles are clipped to it
    water: { x0: -0.22, x1: 0.22, y0: -0.26, y1: -0.16, z0: 0.32, z1: 1.7 }, allSides: true,
    fish: 0, colors: [], bubbles: 7, streams: 3,
  },
  column: {
    glass: { x0: -0.13, x1: 0.13, y0: -0.13, y1: 0.13, z0: 0.26, z1: 1.78 }, // the water as seen through the glass: fish and bubbles are clipped to it
    water: { x0: -0.1, x1: 0.1, y0: -0.12, y1: -0.05, z0: 0.28, z1: 1.76 }, allSides: true,
    fish: 0, colors: [], bubbles: 10, streams: 3,
  },
};

export const STREET = {
  sidewalk: 4.5, road: 7,
  pavement: 0x55535f, grout: 0x46444f, curb: 0x7a7884, asphalt: 0x1d1b24, laneLine: 0xc9a640,
  carpet: 0x8c1426, carpetEdge: 0xd4a53a, rope: 0xb0102a, brass: 0xd4a53a,
  lampPost: 0x2a2a33, lampGlow: 0xffd77a, lampEvery: 6,
  buildings: [0x2a2438, 0x262a3a, 0x30283a, 0x232433], windowLit: 0xf2c75c, windowDark: 0x16141e,
  lineOut: 3.1, lineLength: 6, startInLine: 3, bouncerCharacter: 4,
  msPerTile: 420, admitEveryMs: 1500, partyAdmitMs: 3000, passerEveryMs: [2200, 4500],
  // A livelier street: some passers-by walk in twos and threes, and small
  // groups stand chatting on the sidewalk, breaking up now and then.
  // The buildings along each back road, in order (art/blender/build_buildings.py).
  // Down the road behind the right wall, then on down the left one, each
  // building once (about 20 fit; the last two only if a road were longer).
  buildingRow: ['hotel', 'records', 'pizza', 'cocktail', 'bowling', 'walkup', 'karaoke', 'barber', 'tower', 'gym',
    'cinema', 'noodles', 'arcade', 'tattoo', 'bodega', 'diner', 'pawn', 'garage', 'tacos', 'liquor', 'laundromat', 'walkupDark'],
  groupChance: 0.25, hangouts: 2, hangoutMs: [25000, 50000],
};

// The floor tiles are invisible (the seamless bare floor shows through, see
// drawBareFloor()); this is only the colour they're reset to.
export const FLOOR_COLOR = 0x5d5e66;

// Each second, the club gains this share of its props' total fanRate in
// fans. The rest of a club's fans come from patrons: drinks, tips, and how
// happy they are when they leave (see mood.js).
export const PASSIVE_FAN_SHARE = 0.05; // small: fans (XP) come mostly from guests (see XP)

// Staff wages are paid on this interval (see STAFF_TYPES in catalog.js).
export const WAGE_INTERVAL_MS = 30000;
// After a drink, how long until a patron is thirsty again and heads back
// to a bar. (Was 60-110 s: half the crowd was always at the bar, and when
// the lines filled, thirsty guests stormed out; October 2026 check.)
export const THIRST_INTERVAL = [110000, 190000];

// Facings are in degrees, matching the rotation applied in Blender: 0/90/180/270.
export const FACINGS = [0, 90, 180, 270];

// ---------------------------------------------------------------------
// Patron/visitor system. This is the actual gameplay loop: NPCs walk in
// at the entrance tile, wander the floor, and periodically tip — that tip
// is real cash income now, not just the old flat per-second trickle from
// having props placed. The passive fan trickle further down still runs
// as ambient "reputation from having a nice venue" growth, on top of
// this.
// ---------------------------------------------------------------------
// How many guests fit (see patronCapacity() in popularity.js): `base`, plus
// perLevel for every level past 1 (the owner found a level 10 club with only
// 11 guests far too few, October 2026: the limit grew with popularity alone,
// which climbs slowly), plus perRootPopularity x the square root of the
// club's popularity, but never more than one per tilesPerGuest floor tiles
// (20 in the first 10x10 room), so a bigger room still matters, and never
// more than `max`. About 12 at level 5, 20 at level 10, 32 by about level 22.
// The owner wants to see the club, not just a crowd: at most `max` guests
// normally, and a running party lets in `partyBonus` more, never past
// `partyMax` (40) (October 2026; it was 80, and a long-played club had 57).
export const CAPACITY = { base: 8, perLevel: 1, perRootPopularity: 0.8, tilesPerGuest: 5, max: 32, partyBonus: 8, partyMax: 40 };
// Popularity (see popularity.js): the club's reputation. Each guest's visit
// moves it: leaving happy (mood 70+) +happy, content (40+) +content, unhappy
// +unhappy, storming out +stormOut. It sets how many guests fit
// (CAPACITY) and brings guests faster: arrivalPer faster per point, up to
// arrivalMax (so 1.6x at 400).
export const POPULARITY = { happy: 3, content: 1, unhappy: -1, stormOut: -5, arrivalPer: 0.0015, arrivalMax: 0.6 };
// Fans needed for each level (fans are the game's XP). Level L needs
// first + step*(L-1) + curve*(L-1)^2 more to reach the next one, so each
// level takes a little longer than the last, but gently (the owner asked
// that the jumps not get so big that players feel stuck). Tuned against a
// simulated club (tools/balance_sim.py): level 2 in about 5 minutes, 10 in
// about 1h35, 20 in about 6.5 hours, 30 in about 15, 40 in about 28 (made a
// touch faster, about 10%, in October 2026: the owner asked).
export const LEVEL_FANS = { first: 185, step: 162, curve: 5.4 };
// Where XP (the save calls it fans) comes from: mostly good service,
// satisfied visits and successful parties, not guests just moving between
// activities; and buying things: perDollar XP for each $ spent on
// furniture, decorations, floors, wallpaper and expansions. Moving gives
// none, and selling takes back what the item gave.
// Guests: enter (walking in), drinkServed, danceDone (a dance finished),
// seated (sitting down), admire (a decoration admired); leaving happy is
// LEAVING_FANS in mood.js; a troublemaker walked out is TROUBLE.xp.
// Buying: perDollar of the price, between purchaseMin and purchaseMax, and
// majorUpgrade for an expansion row, a DJ booth upgrade or bartender
// training; only the first time you buy each item (boughtTypes, saved as
// `bought`), so buying and selling can't farm XP.
export const XP = { enter: 1, drinkServed: 3, danceDone: 2, seated: 2, admire: 3, partyPerGuest: 1, partyMax: 60, perDollar: 0.05, purchaseMin: 5, purchaseMax: 30, majorUpgrade: 40 };
// Guest visits (see scene/activities.js): a guest stays visitMs, moving
// between activities that each last about their range (ms). They finish
// what they're doing before leaving; overstayMs past that, they're sent off.
export const VISIT = {
  visitMs: [4 * 60000, 8 * 60000],
  danceMs: [30000, 90000],
  drinkMs: [20000, 45000],
  sitMs: [30000, 75000],
  chatMs: [30000, 75000],
  wanderMs: [10000, 25000],
  overstayMs: 120000,
  thirstGraceMs: 5000, // thirsty this long, they stop what they're doing for a drink
  drinkSeatChance: 0.75, // with a drink, how often a guest goes and sits down with it (if a seat is free)
};
// Kinds of guest (see activities.js): `share` is how common each is,
// `weights` how much they like each activity, `tip` multiplies their tips;
// `pricey` ones order from the top half of the drink menu, `vipSeats` ones
// head for VIP booths first, `trouble` ones are troublemakers (security.js).
// The `luxury` kinds get more common the fancier the club: their share is
// multiplied by 1 + luxury / GUEST_LUXURY.per.
export const GUEST_TYPES = [
  { key: 'regular', label: 'Easygoing', share: 34, tip: 1, weights: { dance: 3, drink: 3, sit: 2, chat: 3, wander: 1 } },
  { key: 'partier', label: 'Party Animal', share: 22, tip: 1, weights: { dance: 6, drink: 5, sit: 1, chat: 2, wander: 1 } },
  { key: 'social', label: 'Social Butterfly', share: 22, tip: 1, weights: { dance: 1, drink: 2, sit: 5, chat: 6, wander: 1 } },
  { key: 'bigSpender', label: 'Big Spender', share: 9, luxury: true, tip: 1.6, pricey: true, weights: { dance: 2, drink: 6, sit: 2, chat: 2, wander: 1 } },
  { key: 'highRoller', label: 'High Roller', share: 5, luxury: true, tip: 2, pricey: true, vipSeats: true, weights: { dance: 1, drink: 3, sit: 7, chat: 2, wander: 1 } },
  { key: 'vip', label: 'VIP Guest', share: 1.5, luxury: true, tip: 3, pricey: true, vipSeats: true, weights: { dance: 2, drink: 4, sit: 5, chat: 2, wander: 1 } },
  { key: 'troublemaker', label: 'Troublemaker', share: 6, tip: 0.5, trouble: true, weights: { dance: 2, drink: 3, sit: 1, chat: 4, wander: 4 } },
];
export const GUEST_LUXURY = { per: 300 };
// Happiness (see mood.js, activities.js, seating.js): seats have a comfort of
// 1-5 by price (comfortCosts: the price each star needs; VIP booths +1), and
// seated guests cheer up comfortFactor[comfort] times as fast and sit that
// much longer. Admiring a decoration gives admireMood. A guest still happy
// (stayMood+) when their visit ends stays stayLonger longer, once. A guest
// who wanted to do something and found nothing free loses nothingToDoMood,
// at most once every nothingToDoEveryMs.
export const HAPPINESS = { comfortCosts: [0, 60, 150, 300, 700], comfortFactor: [0, 0.6, 0.85, 1.1, 1.35, 1.6], admireMood: 10, stayMood: 75, stayLonger: 0.4, nothingToDoMood: 1.5, nothingToDoEveryMs: 45000 };
export const PATRON_SPAWN_INTERVAL = [4000, 7000]; // ms between spawn attempts
export const PATRON_MOVE_INTERVAL = [1500, 3000];  // ms a patron waits between wander steps
// A patron who's actually landed somewhere worth being — a dance floor tile,
// or a tile next to a revenue prop (bar/DJ/etc, see isNearRevenueProp()) —
// sticks around noticeably longer than one standing on a random empty tile.
// Without this, arriving at the dance floor meant nothing behaviorally: a
// patron would leave a good spot on the exact same short timer as an empty
// one, so the floor never visibly had anyone actually "hanging out"
// anywhere in particular. Real base-game behavior fix, not a visual one.
export const PATRON_POI_LINGER = [3500, 7000];
// How guests pay, like Nightclub City: a cover charge once at the door, then
// each drink (its price plus a tip of drinkTip x the price), and now and
// then a tip while they're dancing (every danceTipEvery ms, $danceTip).
export const MONEY = { cover: 5, drinkTip: [0.2, 0.5], danceTip: [1, 3], danceTipEvery: [20000, 35000] };
export const PATRON_TIP_INTERVAL = MONEY.danceTipEvery; // ms between a dancer's tips
// Each patron token gets its own skin tone, outfit color, and hair (color +
// style, or none at all) picked independently at spawn — see
// drawPatronSprite() — so a full floor reads as a crowd of individuals
// instead of the same handful of color-coded blobs repeating.
export const PATRON_SKIN_TONES = [0xffd9b3, 0xf0b088, 0xc98a5c, 0x9c6b43, 0x6e4a30, 0x4a3120];
export const PATRON_OUTFIT_COLORS = [0xff6fae, 0x6fd1ff, 0xffe36f, 0x8affc1, 0xd68aff, 0xff9f6f, 0xff4d4d, 0x4d79ff];
export const PATRON_HAIR_COLORS = [0x1a1a1a, 0x3b2414, 0x6b4423, 0xd6b370, 0xb33939, 0x2d2d6b, 0xe0e0e0];
// 'none' skips the hair shape entirely (bald/shaved); everyone else gets one
// of these simple silhouettes — see drawPatronHair().
export const HAIR_STYLES = ['none', 'short', 'tall', 'long'];
// A patron token's own vertical seat: how far above its tile's screen point
// its container sits (see drawPatronSprite()) — scaled with PROP_SCALE like
// every other fixed-pixel size, and pulled into a shared constant since the
// movement/departure tweens below also target this same offset to keep a
// patron from "sinking" back to the raw tile point mid-walk.
export const PATRON_Y_OFFSET = 6 * PROP_SCALE;
// Standing height of the real character sprite on screen, in pixels — a
// design choice (not derived from anything else), picked so patrons read
// clearly as people without dwarfing the tiles. Roughly 2 tile-heights
// tall. The character sprite's own displayHeight is set to this constant
// directly; its width follows proportionally since Phaser scales
// uniformly. Tune this one number to make patrons bigger/smaller overall.
// Matched to Nightclub City: there, a character stands about 1.5x as tall
// as a bar counter, so props and decorations read at the right size around
// them. (It was 3.25 at first, which made characters about 2.4 counters
// tall.)
// Every character in the game (guests, the line and the street, staff,
// bouncers, celebrities) wears this cut-out look while it's set: the
// owner's call, October 2026 ("replace all characters with him for now").
// null brings back each one's own look.
export const EVERYONE_LOOK = 'suit01';
// While EVERYONE_LOOK is set, guests (and the line and street crowd) are a
// random one of these hand-drawn looks; staff and celebrities wear
// EVERYONE_LOOK. A look missing a move (its sheet's `missing`, e.g. not
// drawn dancing yet) never does it (canDoClip() in patrons.js).
export const GUEST_CUTOUTS = ['suit01', 'grey01', 'emo01', 'girl01', 'girl02', 'girl03', 'girl04'];
// The girl looks (girls' names, guests.js). girl01 (October 2026) is drawn in
// every clip; a new look missing its back walk would wait (randomGuestLook()
// skips a look that borrows it) and one not drawn sitting won't sit (canDoClip()).
export const GIRL_LOOKS = ['girl01', 'girl02', 'girl03', 'girl04'];
// Every guest repainted in their own colours, so the crowd never repeats
// (the owner's ask, October 2026: real skin tones, normal clothes and hair
// colours, nothing crazy; scene/variety.js, maps from
// art/characters/cutout/color_map.py). `plain` of guests keep the colours
// they were drawn in, and each part is left as drawn `keep` of the time.
// Light clothes colours only go on clothes drawn light (on dark-drawn ones
// they come out washed-out), and hair drawn dark only gets dark and middle
// shades (blonde on it leaves dark roots). A repaint is a picture of its
// own, thrown away when nobody wears it; at most `maxLive` at once, for
// phones' memory, after which new guests share one.
export const VARIETY = {
  plain: 0.2, keep: 0.2, maxLive: 14,
  skins: [[255, 224, 200], [236, 190, 152], [208, 152, 108], [170, 112, 74], [128, 82, 54], [92, 58, 40]],
  clothes: {
    any: [[24, 26, 32], [28, 34, 58], [112, 22, 38], [36, 66, 48], [64, 66, 74], [80, 36, 96], [36, 58, 104], [96, 64, 40]],
    light: [[236, 232, 224], [196, 176, 146], [200, 202, 208], [222, 196, 200], [184, 206, 226]],
  },
  hair: {
    dark: [[[14, 12, 14], [40, 36, 40], [92, 88, 96]], [[30, 18, 12], [70, 44, 28], [130, 92, 64]], [[54, 32, 18], [120, 78, 44], [190, 140, 96]], [[60, 20, 12], [140, 58, 30], [210, 120, 80]]],
    light: [[[54, 32, 18], [120, 78, 44], [190, 140, 96]], [[60, 20, 12], [140, 58, 30], [210, 120, 80]], [[120, 86, 40], [214, 176, 110], [250, 232, 186]], [[130, 124, 118], [206, 200, 192], [250, 248, 242]], [[110, 66, 30], [176, 118, 62], [226, 176, 120]]],
  },
};
export const CHARACTER_DISPLAY_HEIGHT = 77; // px: was 87.4; the owner found a busy club hard to see, October 2026
// How far above a patron's feet their tip / drink popups start.
export const PATRON_POPUP_Y = CHARACTER_DISPLAY_HEIGHT * 0.8;

// Camera zoom: the club starts zoomed in, and the mouse wheel or the +/-
// buttons zoom between these limits.
// Floor and dance floor tiles are drawn this much bigger than a tile so
// neighbours overlap and no seams show between them.
export const FLOOR_OVERLAP = 1.04;
export const ZOOM_DEFAULT = 1.35;
export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 2.2;


// localStorage key for the save file. Bumping this (v1 -> v2) is the
// escape hatch if the save shape ever changes incompatibly — old saves
// under the old key are just ignored rather than crashing on load.
// The drinks the bars can serve (src/scene/drinks.js), unlocking with level:
// price per drink, fun (1-5, how much it cheers a guest up beyond a plain
// drink) and mix (how long it takes to make, times BAR.serveMs). glass and
// color draw its picture.
// mix: how long it takes to make, times BAR.serveMs. Fancy drinks take a
// little longer, at most about a third (they took up to 2.25x as long as a
// beer and the bars couldn't keep up; October 2026).
export const DRINKS = [
  { key: 'beer', name: 'Beer', price: 8, unlockLevel: 1, fun: 1, mix: 0.8, glass: 'mug', color: '#ffb52e' },
  { key: 'cocktail', name: 'Cocktail', price: 12, unlockLevel: 3, fun: 2, mix: 0.95, glass: 'cocktail', color: '#ff5fa8' },
  { key: 'shots', name: 'Shots', price: 16, unlockLevel: 6, fun: 2, mix: 0.9, glass: 'shots', color: '#ffd23f' },
  { key: 'mojito', name: 'Mojito', price: 20, unlockLevel: 10, fun: 3, mix: 1.05, glass: 'highball', color: '#b8f07a' },
  { key: 'martini', name: 'Martini', price: 26, unlockLevel: 16, fun: 3, mix: 1.1, glass: 'martini', color: '#d6f2ff' },
  { key: 'champagne', name: 'Champagne', price: 40, unlockLevel: 24, fun: 4, mix: 1.2, glass: 'flute', color: '#ffe48a' },
  { key: 'novaNeon', name: 'Nova Neon', price: 60, unlockLevel: 34, fun: 5, mix: 1.3, glass: 'neon', color: '#c04cff' },
];
// Extra mood per fun star (on top of MOOD.drinkMood).
export const DRINK_FUN_MOOD = 3;

// The daily gift (src/scene/daily.js): one a day, a 7-day streak. Cash grows
// by cashPerLevel of itself for every level past 1.
export const DAILY = {
  cashPerLevel: 0.15,
  rewards: [
    { cash: 100 }, { cash: 150, xp: 10 }, { cash: 200 }, { cash: 250, xp: 25 },
    { cash: 300 }, { cash: 400, xp: 50 }, { cash: 600, xp: 100, decor: true },
  ],
};

// The club's name on its neon sign outside (src/scene/clubName.js).
// The sign stands on top of the right wall: fromBack is where its back end
// starts along the wall (gx, from the back corner), postsTall its posts (px).
export const CLUB_SIGN = { defaultName: 'Club Nova', maxLength: 22, fontSize: 30, resolution: 2, chaseMs: 450, postsTall: 12, fromBack: 0.6 };

export const SAVE_KEY = 'clubNovaSave_v2'; // v2: the finer grid (v1 saves don't fit it)

// Test mode (src/scene/testMode.js): the same game opened at .../test/ (or
// with ?test in the address) starts at the top level with lots of cash, on
// its own save so the real club is never touched.
export const TEST_MODE = typeof location !== 'undefined'
  && (/\/test\/(index\.html)?$/.test(location.pathname) || new URLSearchParams(location.search).has('test'));
export const TEST = { saveKey: 'clubNovaSave_v2_test', cash: 10000000, popularity: 400 };

// Fraction of a prop's fixed cost refunded when you right-click to sell it
// back (see sellProp()).
export const SELL_REFUND_RATIO = 0.5;

// How often animated dance floors step a frame (see animateFloors()).
export const FLOOR_TICK_MS = 125;


// Bars: customers queue in a straight line out from the counter, at most
// this many (the first one is ordering).
export const BAR_QUEUE_LENGTH = 4;
// Bar service (see bars.js): a bartender walks walkMsPerUnit per bar unit
// to a customer and takes serveMs to make the drink. Customers never give
// up before patienceMs; after that, every patienceCheckMs each one gives up
// with giveUpChance (showing an angry face for angryMs, losing giveUpMood),
// except the patient ones (patientShare of customers), who keep waiting.
export const BAR = {
  serveMs: 3000, walkMsPerUnit: 380,
  patienceMs: 20000, patienceCheckMs: 2500, giveUpChance: 0.3, patientShare: 0.4, angryMs: 2000, giveUpMood: 8, blockedWarnMs: 20000,
};
// How many bartenders you may hire: one more at each of these levels (one
// to start, two at level 4, ... five at level 15). Extra bartenders can work
// another bar or join a long bar that already has one.
export const BARTENDERS = { levels: [1, 5, 10, 16, 23, 30] };
// Bars are limited by level as well: `perBartender` bar pieces (one long
// bar) for each bartender your level allows, so 3 at level 1, 6 at 5, ...
// (the owner, October 2026: buying 8 bars straight away shouldn't work).
export const BAR_LIMIT = { perBartender: 3 };

// Bass Boost (see boost.js): for durationMs, guests are danceWeight times
// as keen to dance, dancers tip `speedUp` times as often and `tipMultiplier`
// times as much, and about joinShare of the crowd heads for the dance floor
// over the first few seconds (staggerMs). Guests already dancing go wild
// for exciteMs (dancing excitedEnergy times faster, with excitePops heart
// eyes or ! over their heads), then dance `energy` times faster for the
// rest of the boost, and keep going danceExtendMs longer. Then
// cooldownMs before it's ready.
export const BOOST = { durationMs: 60000, cooldownMs: 180000, speedUp: 1.5, tipMultiplier: 1.5, danceChance: 0.75, danceWeight: 5, joinShare: 0.65, staggerMs: [250, 2500], danceExtendMs: [20000, 40000], energy: 1.2, exciteMs: 10000, excitedEnergy: 1.8, excitePops: [2, 3] };
// Drink Rush (see scene/boost.js): for durationMs, guests are drinkWeight
// times as keen on a drink, and about joinShare of them head for the bars
// over the first few seconds (staggerMs). Then cooldownMs before it's ready.
export const RUSH = { durationMs: 45000, cooldownMs: 180000, drinkWeight: 5, joinShare: 0.65, staggerMs: [250, 2500] };

// Mood lighting (see lighting.js): how much the floor and walls are dimmed,
// and the coloured glow under lights. The owner found the glows too strong
// in spots, so they're off for now (`glows: false`).
// Parties (see scene/parties.js): one at a time; a countdown, then
// PARTY_LENGTH_MS of party. crowd: how many extra guests turn up and line
// up outside; leaveOverMs: after
// the party, its guests head home over this spread.
// arrivals/tips/thirst/fans: multipliers (arrivals: guests come this much
// faster; thirst: they want drinks this much sooner; fans: fans from happy
// leavers). shade tints the room's mood lighting.
// While a party runs, guests pick dancing `weight` times as often (and may
// dance again straight after dancing) and dance `longer` times as long, so
// the dance floor packs out like Nightclub City's (the owner's ask).
export const PARTY_DANCE = { weight: 2.5, longer: 1.5 };
export const PARTY_LENGTH_MS = 3 * 60 * 1000;
export const PARTY_COUNTDOWN_MS = 10 * 1000; // from paying to the party starting
export const PARTY_COOLDOWN_MS = 6 * 60 * 1000; // after a party ends, before the next can be thrown (the owner's rule)
// Guests getting along (or not). Dancers side by side sometimes dance
// together. Now and then a chat turns into an argument (💢): the security
// guard inside walks over and usually calms it down (settleChance); if not,
// or if they're still at it after argueMs, it's a short cartoon fight
// (fightMs) and security throws one of them out. At most one at a time,
// and never within cooldownMs of the last.
// Quick reactions over guests' heads (see reactions.js): icon size and how
// far it floats (px), how long it lasts and the random delay before it
// shows (ms), and how often a happy dancer shows one (more often during a
// Bass Boost), if their mood is at least danceMinMood.
export const REACTIONS = {
  size: 24, rise: 26, lifeMs: [1100, 1800], delayMs: [0, 700],
  danceEveryMs: [9000, 20000], danceEveryBoostMs: [3500, 8000], danceMinMood: 50,
};

// Clickable guest bonuses (see bonuses.js): a happy guest (mood at least
// minMood) holds up a gold $ coin about every everyMs; clicking it
// within lifeMs collects `amount`. size: the coin badge,
// tipSize: a decoration tip coin, in px.
export const BONUS = { amount: 88, everyMs: [45000, 75000], lifeMs: 8000, minMood: 70, size: 78, tipSize: 46 };

// Hovering and selecting (see selection.js): the outline glow round
// whatever's under the cursor (colour, strength), round a selected piece,
// the room the glow needs, and how opaque a pixel must be to count as hit.
// Phones and tablets: a tap may move tapSlop px before it counts as a drag;
// a finger that just misses a guest, the DJ or a piece still picks it if it's
// within reach px (objectNear() in selection.js); bonus badges take a tap
// bonusReach times their size from their middle (bonusAt()).
// Sharp screens (phones, tablets, most laptops) have 2-3 real dots per CSS
// pixel; the game draws at up to maxDpr of them so its art isn't stretched
// and blurry (sharpScreen() in world.js). Capped for phones' speed.
export const SHARP = { maxDpr: 2 };
export const TOUCH = { tapSlop: 14, reach: 18, bonusReach: 1.1 };

export const HOVER = { color: 0xffffff, strength: 2.5, selectColor: 0x5dff8a, selectStrength: 4, padding: 10, alphaHit: 40 };

// Admiring decorations (see activities.js): now and then (weight, among the
// guest's activities) a guest stops by a decoration, looks at it for lookMs,
// then says WOW! or OUU! and offers a tip to click: tipPerDollar of the
// decoration's price, between tipMin and tipMax. The same guest won't tip
// for the same decoration again within cooldownMs.
export const ADMIRE = { weight: 1.2, lookMs: 3000, tipPerDollar: 0.08, tipMin: 5, tipMax: 40, cooldownMs: 180000 };

// Goals (see goals.js), in order: three show at a time, and each pays its
// cash and XP when done. `stat` is what's counted (see bumpGoal() and the
// live ones in goalProgress()): drinks, bought, decorBought, bonuses,
// boosts, rushes, dancersAtOnce, parties, expansions, happyGuests, level,
// fullClub, hired, celebs, capacity, rating, admired.
// Club life (src/scene/clubLife.js): things that just happen in the room,
// one at a time, from `fromLevel`: the first firstMs after opening the game,
// then every everyMs. `kneel`: how far the seated drawing drops for a
// proposal, in px. cheerMood: how much it cheers up those watching.
export const LIFE = {
  fromLevel: 2, firstMs: [70000, 130000], everyMs: [110000, 200000], testHurry: 0.15, tickMs: 200, longestMs: 75000, stepMs: 380,
  xp: 10, popularity: 5, cheerMood: 8, kneel: 11, kneelHead: 9,
  sparkChance: 0.75, maxCouples: 3, yesChance: 0.85,
  ringSpots: 9, ringX: 112, ringY: 62, dim: 0.5, // the watchers' arc round a scene, in px, and how dark the rest of the room goes
  soloMs: 7800, soloSpeed: 1.7,
  darkness: 0.82, phoneDarkness: 0.6, blackoutMs: 17000,
  congaStart: 4, congaMax: 11, congaSteps: 66, congaStepMs: 430,
};

// The people the club remembers (src/scene/regulars.js): at most `max`, and
// base + perLevel a level join by chance (joinChance of those leaving at
// least minMood happy). `share` of arrivals are a regular coming back, at
// most maxInside (and maxShare of the guests the club fits) at once, each away for awayMs between nights. A couple is
// ready for a proposal after nightsToPropose nights together, and marries
// after nightsToMarry more.
export const REGULARS = {
  max: 24, base: 4, perLevel: 0.6, joinChance: 0.2, minMood: 75,
  share: 0.45, maxInside: 8, maxShare: 0.35, awayMs: [240000, 600000], testHurry: 0.25, comingMs: 150000,
  chatsToFriends: 1, nightsToPropose: 2, nightsToMarry: 2, milestones: [5, 10, 25, 50],
  storyLines: 8, diaryLines: 20,
};

export const GOALS = [
  { id: 'drinks5', text: 'Serve 5 drinks', stat: 'drinks', target: 5, cash: 40, xp: 10 },
  { id: 'decor1', text: 'Buy a decoration', stat: 'decorBought', target: 1, cash: 30, xp: 5 },
  { id: 'boost1', text: 'Use Bass Boost', stat: 'boosts', target: 1, cash: 40, xp: 10 },
  { id: 'bonus1', text: 'Click a gold $ coin', stat: 'bonuses', target: 1, cash: 30, xp: 5 },
  { id: 'rush1', text: 'Start a Drink Rush', stat: 'rushes', target: 1, cash: 40, xp: 10 },
  { id: 'dance4', text: 'Get 4 guests dancing at once', stat: 'dancersAtOnce', target: 4, cash: 60, xp: 15 },
  { id: 'happy10', text: 'Send 10 guests home happy', stat: 'happyGuests', target: 10, cash: 80, xp: 15 },
  { id: 'drinks25', text: 'Serve 25 drinks', stat: 'drinks', target: 25, cash: 100, xp: 20 },
  { id: 'full1', text: 'Fill your club to the limit', stat: 'fullClub', target: 1, cash: 80, xp: 15 },
  { id: 'expand1', text: 'Expand your club', stat: 'expansions', target: 1, cash: 100, xp: 20 },
  { id: 'level3', text: 'Reach level 3', stat: 'level', target: 3, cash: 150, xp: 0 },
  { id: 'admire3', text: 'Collect 3 tips from guests admiring decorations', stat: 'admired', target: 3, cash: 80, xp: 15 },
  { id: 'buy10', text: 'Buy 10 things for your club', stat: 'bought', target: 10, cash: 120, xp: 25 },
  { id: 'bonus10', text: 'Click 10 gold $ coins', stat: 'bonuses', target: 10, cash: 150, xp: 25 },
  { id: 'dance8', text: 'Get 8 guests dancing at once', stat: 'dancersAtOnce', target: 8, cash: 150, xp: 30 },
  { id: 'cap12', text: 'Get popular enough to fit 12 guests', stat: 'capacity', target: 12, cash: 200, xp: 30 },
  { id: 'drinks100', text: 'Serve 100 drinks', stat: 'drinks', target: 100, cash: 250, xp: 40 },
  { id: 'hire2', text: 'Hire a second bartender', stat: 'hired', target: 1, cash: 150, xp: 25 },
  { id: 'level5', text: 'Reach level 5', stat: 'level', target: 5, cash: 300, xp: 0 },
  { id: 'party1', text: 'Throw a party', stat: 'parties', target: 1, cash: 80, xp: 20 },
  { id: 'celeb1', text: 'Have a celebrity visit', stat: 'celebs', target: 1, cash: 250, xp: 40 },
  { id: 'rating4', text: 'Earn a 4-star club rating', stat: 'rating', target: 4, cash: 300, xp: 50 },
  { id: 'happy100', text: 'Send 100 guests home happy', stat: 'happyGuests', target: 100, cash: 400, xp: 60 },
  { id: 'parties3', text: 'Throw 3 parties', stat: 'parties', target: 3, cash: 200, xp: 40 },
  { id: 'drinks250', text: 'Serve 250 drinks', stat: 'drinks', target: 250, cash: 500, xp: 80 },
  { id: 'cap16', text: 'Get popular enough to fit 16 guests', stat: 'capacity', target: 16, cash: 500, xp: 80 },
  { id: 'celebs5', text: 'Have 5 celebrity visits', stat: 'celebs', target: 5, cash: 600, xp: 100 },
  { id: 'level8', text: 'Reach level 8', stat: 'level', target: 8, cash: 800, xp: 0 },
  { id: 'parties10', text: 'Throw 10 parties', stat: 'parties', target: 10, cash: 800, xp: 120 },
  { id: 'level10', text: 'Reach level 10', stat: 'level', target: 10, cash: 1500, xp: 0 },
  // The longer game: the October 2026 list ran out around level 10.
  { id: 'dance15', text: 'Get 15 guests dancing at once', stat: 'dancersAtOnce', target: 15, cash: 1500, xp: 150 },
  { id: 'admire50', text: 'Collect 50 tips from guests admiring decorations', stat: 'admired', target: 50, cash: 1500, xp: 150 },
  { id: 'cap24', text: 'Get popular enough to fit 24 guests', stat: 'capacity', target: 24, cash: 2000, xp: 180 },
  { id: 'expand8', text: 'Expand your club 8 times', stat: 'expansions', target: 8, cash: 2500, xp: 200 },
  { id: 'level15', text: 'Reach level 15', stat: 'level', target: 15, cash: 3000, xp: 0 },
  { id: 'drinks1000', text: 'Serve 1,000 drinks', stat: 'drinks', target: 1000, cash: 3000, xp: 250 },
  { id: 'happy500', text: 'Send 500 guests home happy', stat: 'happyGuests', target: 500, cash: 3000, xp: 250 },
  { id: 'buy100', text: 'Buy 100 things for your club', stat: 'bought', target: 100, cash: 3000, xp: 250 },
  { id: 'level20', text: 'Reach level 20', stat: 'level', target: 20, cash: 5000, xp: 0 },
  { id: 'celebs15', text: 'Have 15 celebrity visits', stat: 'celebs', target: 15, cash: 5000, xp: 400 },
  { id: 'rating5', text: 'Earn a 5-star club rating', stat: 'rating', target: 5, cash: 6000, xp: 500 },
  { id: 'cap32', text: 'Get popular enough to fit 32 guests', stat: 'capacity', target: 32, cash: 6000, xp: 500 },
  { id: 'parties30', text: 'Throw 30 parties', stat: 'parties', target: 30, cash: 7000, xp: 600 },
  { id: 'level30', text: 'Reach level 30', stat: 'level', target: 30, cash: 10000, xp: 0 },
  { id: 'dance25', text: 'Get 25 guests dancing at once', stat: 'dancersAtOnce', target: 25, cash: 10000, xp: 800 },
  { id: 'drinks5000', text: 'Serve 5,000 drinks', stat: 'drinks', target: 5000, cash: 12000, xp: 1000 },
  { id: 'level40', text: 'Reach level 40', stat: 'level', target: 40, cash: 20000, xp: 0 },
  { id: 'celebs50', text: 'Have 50 celebrity visits', stat: 'celebs', target: 50, cash: 20000, xp: 1500 },
  { id: 'happy2500', text: 'Send 2,500 guests home happy', stat: 'happyGuests', target: 2500, cash: 25000, xp: 1500 },
  { id: 'level50', text: 'Reach level 50', stat: 'level', target: 50, cash: 40000, xp: 0 },
];

// Bouncers (security.js): the club starts with one; levels lets you hire
// one more at each of the later levels, for hireCost (first is the house
// guard, free) and `wage` every WAGE_INTERVAL_MS like bartenders.
// characters are their looks (patron sheets), all in black.
export const BOUNCERS = { levels: [1, 8, 18, 30], hireCost: [0, 300, 900, 2000], wage: 3, characters: [4, 4, 4, 4] };
// Troublemakers (security.js, the 'troublemaker' GUEST_TYPES). Every annoyEveryMs
// one bothers the guests within annoyRange tiles (annoyMood off their mood).
// A bouncer within detectRange tiles of one who has caused trouble walks
// over and walks them out the door, for `xp` XP.
export const TROUBLE = { annoyEveryMs: [7000, 12000], annoyRange: 2, annoyMood: 6, detectRange: 8, xp: 5 };
export const SECURITY = {
  character: 4, scale: 1, stepMs: 380, // guest size (was 1.12; the owner found the bouncer too big, October 2026)
  // Livelier since October 2026 (the owner wasn't seeing fights): more
  // arguments, and fewer talked down.
  argueChance: 0.22, cooldownMs: 60 * 1000, argueMs: [7000, 11000],
  settleChance: 0.45, fightMs: 3500, moodHit: 12,
  danceTogetherChance: 0.35,
};

// The Celebrity List (see celebrities.js): each unlocks at a club level and
// from then on drops in on their own now and then: one every visitEveryMs
// (the first firstVisitMs after the game opens), joining the line outside. `fame` is their stars (1-5); `character`
// is their look (a patron sheet). Celebrities tip 1 + tipPerFame x fame
// times as much and bring fansPerFame x fame extra fans leaving happy.
// Staff and celebrities in their own looks (looks.js): the drawn guy
// recoloured. cloth is the suit; people are faces (skin, and a hair ramp
// from shadow to highlight; null leaves them as drawn) a job's staff take
// turns with; wears is drawn on top.
const HAIR = {
  black: [[14, 12, 14], [40, 36, 40], [92, 88, 96]], brown: [[30, 18, 12], [70, 44, 28], [130, 92, 64]],
  chestnut: [[54, 32, 18], [120, 78, 44], [190, 140, 96]], ginger: [[60, 20, 12], [140, 58, 30], [210, 120, 80]],
  blond: [[96, 66, 30], [190, 146, 84], [246, 222, 166]], silver: [[84, 84, 94], [160, 162, 174], [232, 234, 242]],
  blue: [[10, 24, 70], [30, 80, 190], [120, 190, 255]],
};
export const LOOKS = {
  people: [
    { skin: null, hair: HAIR.brown }, { skin: [128, 82, 54], hair: HAIR.black }, { skin: [255, 224, 200], hair: HAIR.ginger },
    { skin: [208, 152, 108], hair: HAIR.black }, { skin: [236, 190, 152], hair: HAIR.blond }, { skin: [170, 112, 74], hair: HAIR.brown },
  ],
  bartender: { cloth: [132, 26, 50], people: [0, 1, 2, 3, 4, 5] },
  dj: { cloth: [104, 52, 176], skin: null, hair: HAIR.black, wears: ['headphones'] },
  bouncer: { cloth: [34, 36, 44], people: [3, 1, 4, 5], wears: ['shades'] },
  celebs: {
    rico: { cloth: [226, 172, 56], skin: [208, 152, 108], hair: HAIR.black, wears: ['shades'] },
    max: { cloth: [40, 120, 220], skin: [255, 224, 200], hair: HAIR.blond },
    kai: { cloth: [214, 60, 36], skin: [128, 82, 54], hair: HAIR.black, wears: ['headphones'] },
    leo: { cloth: [226, 90, 160], skin: [236, 190, 152], hair: HAIR.chestnut },
    tony: { cloth: [36, 130, 92], skin: [236, 190, 152], hair: HAIR.silver, wears: ['shades'] },
    jett: { cloth: [250, 250, 255], skin: [170, 112, 74], hair: HAIR.blue },
  },
};
export const CELEBRITIES = [
  { key: 'rico', name: 'Rico Diamond', level: 8, fame: 1, character: 1 },
  { key: 'max', name: 'Max Volt', level: 13, fame: 1, character: 7 },
  { key: 'kai', name: 'DJ Kai Blaze', level: 18, fame: 2, character: 3 },
  { key: 'leo', name: 'Leo Lux', level: 24, fame: 3, character: 5 },
  { key: 'tony', name: 'Tony Fame', level: 30, fame: 4, character: 9 },
  { key: 'jett', name: 'Jett Starr', level: 37, fame: 5, character: 11 },
];
// Celebrities (see celebrities.js). The first visit is by invitation only:
// inviteCost by fame (index = stars), and they turn up inviteArriveMs later.
// How good a time they have adds to their liking for the club (0-100,
// `liking`: mood above or below 50 times `mood`, a VIP booth seat, a drink
// on the house, `perStar` for each star the club is rated above 3, minus
// `stormedOut` if they leave angry). Once they've been, they come back on
// their own if they like the club at least minLikingToReturn: every
// returnEveryMs[0] at that, down to returnEveryMs[1] at full liking (give
// or take returnJitter). At regularLiking they're a VIP regular. When one
// walks in, guests inside get star eyes or go wild, and fanTipChance of
// them throw a tip of fanTip dollars.
export const CELEB = {
  tipPerFame: 0.5, fansPerFame: 3,
  inviteCost: [0, 250, 500, 1000, 1800, 3000], inviteArriveMs: [5000, 12000],
  // Popularity the club needs before a celebrity of each fame will take an
  // invitation (the owner's rule, October 2026).
  popularityNeeded: [0, 40, 100, 180, 280, 400],
  liking: { mood: 0.4, vipSeat: 10, onTheHouse: 8, perStar: 4, stormedOut: 25 },
  minLikingToReturn: 10, returnEveryMs: [600000, 120000], returnJitter: 0.3, regularLiking: 70,
  fanTipChance: 0.45, fanTip: [5, 20],
};
// Prices raised in October 2026 with the shop's (the owner found money too
// easy), then trimmed a quarter when guests drank less: each about 4
// minutes of a club's takings at its unlock level.
export const PARTIES = [
  { key: 'house', label: 'House Party', emoji: '🏠', cost: 250, unlockLevel: 5, arrivals: 1.3, tips: 1.25, thirst: 1.1, fans: 1.2, shade: 0x1a0b2e, crowd: 6, leaveOverMs: [10000, 70000],
    blurb: 'Invite the neighbours. A couple more guests and a friendly crowd.' },
  { key: 'hiphop', label: 'Hip Hop Night', emoji: '🎤', cost: 600, unlockLevel: 10, arrivals: 1.5, tips: 1.4, thirst: 1.3, fans: 1.4, shade: 0x2e0b12, crowd: 9, leaveOverMs: [10000, 70000],
    blurb: 'Big beats, bigger crowd. Guests drink more and tip better.' },
  { key: 'neon', label: 'Neon Night', emoji: '💜', cost: 1500, unlockLevel: 17, arrivals: 1.7, tips: 1.6, thirst: 1.4, fans: 1.7, shade: 0x2a0636, crowd: 12, leaveOverMs: [10000, 70000],
    blurb: 'Glow sticks and neon paint. The whole town wants in.' },
  { key: 'gala', label: 'VIP Gala', emoji: '🥂', cost: 2500, unlockLevel: 23, arrivals: 2, tips: 2, thirst: 1.5, fans: 2, shade: 0x2e2306, crowd: 15, leaveOverMs: [10000, 70000],
    blurb: 'Red carpet, champagne, the A-list. Huge tips and XP.' },
  { key: 'glow', label: 'Foam Party', emoji: '🫧', cost: 3500, unlockLevel: 27, arrivals: 2.2, tips: 2.2, thirst: 1.6, fans: 2.2, shade: 0x062a2e, crowd: 17, leaveOverMs: [10000, 70000],
    blurb: 'Bubbles everywhere and shades on. A packed, happy floor.' },
  { key: 'masquerade', label: 'Masquerade Ball', emoji: '🎭', cost: 5000, unlockLevel: 33, arrivals: 2.4, tips: 2.5, thirst: 1.6, fans: 2.4, shade: 0x2e0624, crowd: 19, leaveOverMs: [10000, 70000],
    blurb: 'Masks, gowns and mystery. The fanciest guests in town, tipping big.' },
  { key: 'rave', label: 'Neon Rave', emoji: '🌈', cost: 6500, unlockLevel: 39, arrivals: 2.7, tips: 2.7, thirst: 1.8, fans: 2.7, shade: 0x0a062e, crowd: 22, leaveOverMs: [10000, 70000],
    blurb: 'The biggest night of the year: lasers, bass and a line round the block.' },
];
// A bartender's Bottoms Up! (see scene/guests.js): for durationMs they mix
// and walk `speed` times as fast, then need cooldownMs to recover. When a
// line reaches slammedLine the bartender says so in a speech bubble (at
// most every hintEveryMs), suggesting it.
export const BOTTOMS_UP = { durationMs: 30 * 1000, speed: 2, cooldownMs: 90 * 1000, slammedLine: 3, hintEveryMs: 60 * 1000, sayMs: 4500 };
// DJ, bar and seating upgrades (src/scene/upgrades.js).
// A better DJ booth entertains more: dancers have fun djQuality times as fast,
// from qualityMin (the cheapest booth) to qualityMax (the priciest).
// Song Dedication (guest card): the DJ plays one for that guest, +dedicationMood
// mood and +dedicationFun fun, then needs dedicationCooldownMs.
export const DJ = { qualityMin: 0.8, qualityMax: 1.5, dedicationMood: 25, dedicationFun: 25, dedicationCooldownMs: 120 * 1000 };
// Bar Tricks (bartender card): for durationMs that bar's tips are
// tipMultiplier times bigger, and guests within range tiles cheer up by
// cheerMood; then cooldownMs.
export const BAR_TRICKS = { durationMs: 30 * 1000, cooldownMs: 120 * 1000, tipMultiplier: 1.5, cheerMood: 8, range: 4 };
// Bartender training (Staff panel): each level makes every bartender work
// speedPer faster. Level n costs costs[n-1] and unlocks at levels[n-1].
export const BAR_TRAINING = { costs: [400, 1200, 3000], levels: [3, 8, 15], speedPer: 0.2 };
// Drink stock (restocked by clicking the drink meter): every drink served uses one; the bars hold
// base + perBarUnit per bar unit. Restocking costs costPerDrink a drink. At
// lowShare the bartender warns, and with none left they can't serve. The
// bars hold base + perGuest per guest the club fits: about 12-20 minutes
// of drinks at any size (balance-checked with a simulated club).
export const DRINK_STOCK = { base: 30, perGuest: 6, costPerDrink: 2, lowShare: 0.2, warnEveryMs: 60 * 1000 };
// VIP booths: a high roller, VIP guest or celebrity who sits at one pays a
// reservation of feeShare of the booth's price (at least feeMin).
export const VIP_BOOTH = { feeShare: 0.1, feeMin: 20 };
// Luxury (see luxury() in economy.js): a tenth of what everything placed,
// painted and papered cost. Each point raises tips by luxuryTipPerPoint,
// up to luxuryTipMax extra.
export const LUXURY = { perDollar: 0.1, tipPerPoint: 0.001, tipMax: 1 };
// The DJ's songs (see scene/songs.js and TRACKS in music.js): each plays
// lengthMs, then the next one starts. Liking a song gives likeFans, once a
// song; a new song gives everyone dancing newSongFun fun.
export const SONGS = { lengthMs: 60 * 1000, likeFans: 1, newSongFun: 10 };
// The club's star rating (see rating.js). The club runs one endless night;
// every sampleMs it gets stars for how happy the crowd was (one, plus one
// for each of starVibes its average vibe reached) and starFans bonus fans.
// The rating is the average of the last `samples` of those. Each star above
// 3 brings guests arrivalsPerStar faster (and each below, slower).
// The club rating (rating.js): `quality` gives points (100 in all) for
// luxury (all of them at fullLuxury), different decorations (fullVariety
// kinds), seats (seatsPerGuest per guest the club fits), dance floor tiles
// (danceTilesPerGuest per guest) and the DJ booth's quality; 1 star + one
// per 25 points. The crowd's mood still earns starFans every sampleMs.
export const RATING = { samples: 5, sampleMs: 60 * 1000, starVibes: [40, 55, 70, 85], starFans: [0, 0, 1, 1, 2], arrivalsPerStar: 0.08,
  quality: { luxury: 40, fullLuxury: 1500, variety: 20, fullVariety: 8, seats: 15, seatsPerGuest: 0.5, dance: 10, danceTilesPerGuest: 0.5, dj: 15 } };
export const MOOD_LIGHTING = { color: 0x0b0418, floorAlpha: 0.3, wallAlpha: 0.2, glows: false, glowAlpha: 0.55 };
