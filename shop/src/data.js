// Everything you can sell and build. Balance lives here.

// cat: which display holds it. cost: what you pay. base: a fair price.
// fans: who buys it (K knight, B barbarian, M mage, R rogue, H hooded rogue)
export const ITEMS = {
  ale: { name: 'Courage ale', model: 'potion:amber', cat: 'potion', level: 1, cost: 5, base: 10, fans: 'KB' },
  heal: { name: 'Healing potion', model: 'potion:red', cat: 'potion', level: 1, cost: 8, base: 15, fans: 'KBMRH' },
  dagger: { name: 'Dagger', model: 'dagger', cat: 'weapon', level: 1, cost: 15, base: 27, fans: 'RHK' },
  mana: { name: 'Mana potion', model: 'potion:blue', cat: 'potion', level: 2, cost: 14, base: 25, fans: 'M' },
  round: { name: 'Round shield', model: 'shield_round_color', cat: 'shield', level: 2, cost: 20, base: 35, fans: 'KB' },
  sword: { name: 'Short sword', model: 'sword_1handed', cat: 'weapon', level: 2, cost: 28, base: 48, fans: 'KR' },
  wand: { name: 'Wand', model: 'wand', cat: 'magic', level: 2, cost: 30, base: 52, fans: 'M' },
  cure: { name: 'Antidote', model: 'potion:green', cat: 'potion', level: 3, cost: 20, base: 35, fans: 'RHB' },
  axe: { name: 'Hand axe', model: 'axe_1handed', cat: 'weapon', level: 3, cost: 40, base: 68, fans: 'B' },
  book: { name: 'Spellbook', model: 'spellbook_closed', cat: 'magic', level: 3, cost: 50, base: 85, fans: 'M' },
  bow: { name: 'Hunting bow', model: 'bow_withString', cat: 'long', level: 3, cost: 55, base: 92, fans: 'R' },
  vanish: { name: 'Vanishing potion', model: 'potion:purple', cat: 'potion', level: 4, cost: 45, base: 78, fans: 'HM' },
  crest: { name: 'Crest shield', model: 'shield_badge_color', cat: 'shield', level: 4, cost: 60, base: 100, fans: 'K' },
  xbow: { name: 'Crossbow', model: 'crossbow_1handed', cat: 'long', level: 4, cost: 75, base: 125, fans: 'HR' },
  staff: { name: 'Wizard staff', model: 'staff', cat: 'long', level: 5, cost: 95, base: 160, fans: 'M' },
  greataxe: { name: 'Great axe', model: 'axe_2handed', cat: 'weapon', level: 5, cost: 120, base: 200, fans: 'B' },
  dragon: { name: 'Dragon shield', model: 'shield_spikes_color', cat: 'shield', level: 6, cost: 150, base: 250, fans: 'KB' },
  hero: { name: "Hero's sword", model: 'sword_2handed_color', cat: 'weapon', level: 6, cost: 180, base: 300, fans: 'KR' },
  siege: { name: 'Heavy crossbow', model: 'crossbow_2handed', cat: 'long', level: 7, cost: 210, base: 350, fans: 'HB' },
};
// Potions nobody sells: you have to work out the recipe and brew them.
for (const [id, name, color, base, fans] of [
  ['love', 'Love potion', 'pink', 32, 'KMR'],
  ['might', "Giant's tonic", 'bronze', 62, 'KB'],
  ['feather', 'Featherfall potion', 'sky', 55, 'RMH'],
  ['ghost', 'Ghost-sight potion', 'white', 90, 'MH'],
  ['luck', 'Lucky draught', 'gold', 95, 'KBMRH'],
  ['fire', "Dragon's breath", 'orange', 200, 'KB'],
  ['life', 'Elixir of life', 'teal', 260, 'KBMRH'],
]) ITEMS[id] = { name, model: `potion:${color}`, cat: 'potion', secret: id, base, fans };

// Special weapons. Nobody can make them until a hero brings home the blueprint (place: where it is hidden).
export const PLANS = {
  fang: { name: 'Moonfang dagger', place: 'woods', cat: 'weapon', cost: 46, base: 88, fans: 'RHK', about: 'Curved like the moon, and just as quiet.' },
  thorn: { name: 'Thornbow', place: 'woods', cat: 'long', cost: 66, base: 125, fans: 'RH', about: 'It grew this way. Water it on Sundays.' },
  grave: { name: 'Gravewarden shield', place: 'crypt', cat: 'shield', cost: 92, base: 175, fans: 'KB', about: 'It stares back at whoever hits it.' },
  frost: { name: 'Frost blade', place: 'crypt', cat: 'weapon', cost: 115, base: 220, fans: 'KRB', about: 'Never melts. Never leave it in your lap.' },
  ember: { name: 'Ember axe', place: 'peak', cat: 'weapon', cost: 200, base: 380, fans: 'BK', about: 'Forged in dragon fire, and still warm.' },
  storm: { name: 'Stormcaller staff', place: 'peak', cat: 'long', cost: 225, base: 430, fans: 'MH', about: 'Please do not point it at the roof.' },
};
for (const [id, p] of Object.entries(PLANS)) ITEMS[id] = { ...p, model: `arm:${id}`, plan: id };

// Brewing. Three herbs go in, BATCH bottles come out. Each cauldron brews BREWS batches a day.
export const HERBS = {
  berry: { name: 'Redberries', level: 1, cost: 3 },
  moss: { name: 'Swamp moss', level: 1, cost: 3 },
  mint: { name: 'Frost mint', level: 1, cost: 4 },
  sun: { name: 'Sunpetal', level: 1, cost: 5 },
  mush: { name: 'Moonshroom', level: 3, cost: 8 },
  root: { name: 'Mandrake root', level: 3, cost: 10 },
  dust: { name: 'Stardust', level: 4, cost: 40 },
  scale: { name: 'Scale dust', level: 6, cost: 150 },
};
export const BATCH = 3, BREWS = 2;
// Recipes start as a clue in the recipe book, except the first.
export const RECIPES = {
  heal: { herbs: ['berry', 'berry', 'mint'] },
  mana: { herbs: ['mint', 'mint', 'sun'], clue: 'Mint, and mint again, and something that opens at dawn.' },
  love: { herbs: ['berry', 'sun', 'sun'], clue: 'Something red for the lips, two blooms for the heart.' },
  cure: { herbs: ['moss', 'moss', 'root'], clue: 'The swamp cures the swamp. Twice. Then dig.' },
  might: { herbs: ['root', 'root', 'berry'], clue: 'Two that scream when pulled, and one red drop of courage.' },
  feather: { herbs: ['mush', 'mint', 'sun'], clue: 'A cap that glows, a leaf that chills, a flower that looks up.' },
  vanish: { herbs: ['mush', 'mush', 'dust'], clue: 'Two caps by moonlight, and a pinch of the night sky.' },
  ghost: { herbs: ['dust', 'mush', 'moss'], clue: 'A star, a glowing cap, and whatever covers old graves.' },
  luck: { herbs: ['sun', 'dust', 'berry'], clue: 'Sunlight, starlight, and something sweet.' },
  fire: { herbs: ['scale', 'root', 'root'], clue: 'Take what a dragon shed. Wake it with two screaming roots.' },
  life: { herbs: ['scale', 'dust', 'sun'], clue: 'Dragon, star and sun. One of each.' },
};
for (const [id, r] of Object.entries(RECIPES)) {
  r.level = Math.max(...r.herbs.map((h) => HERBS[h].level));
  r.cost = r.herbs.reduce((n, h) => n + HERBS[h].cost, 0);
  ITEMS[id].cost ??= Math.round(r.cost / BATCH);
}
export const CATS = { potion: 'Potions', weapon: 'Weapons', shield: 'Shields', magic: 'Magic', long: 'Bows and staffs' };

// w x d: floor size in tiles. Displays have a cat; decorations have charm.
export const FURNITURE = {
  counter: { name: 'Counter', w: 3, d: 2, fixed: true },
  shelf: { name: 'Potion shelf', w: 2, d: 1, cat: 'potion', level: 1, cost: 60, tall: 2.95 },
  rack: { name: 'Weapon rack', w: 2, d: 1, cat: 'weapon', level: 1, cost: 70, tall: 2.1 },
  shields: { name: 'Shield stand', w: 2, d: 1, cat: 'shield', level: 2, cost: 80, tall: 2.5 },
  table: { name: 'Magic table', w: 2, d: 1, cat: 'magic', level: 2, cost: 90 },
  barrel: { name: 'Bow barrel', w: 1, d: 1, cat: 'long', level: 3, cost: 90 },
  bigshelf: { name: 'Grand potion shelf', w: 3, d: 1, cat: 'potion', level: 3, cost: 240, tall: 3.2 },
  bigrack: { name: 'Grand weapon wall', w: 3, d: 1, cat: 'weapon', level: 5, cost: 380, tall: 3.55 },

  plant: { name: 'Potted fern', w: 1, d: 1, charm: 3, level: 1, cost: 20 },
  candles: { name: 'Candle stand', w: 1, d: 1, charm: 4, level: 1, cost: 30, tall: 2.1 },
  rug: { name: 'Red rug', w: 3, d: 2, charm: 5, level: 1, cost: 40, flat: true },
  chest: { name: 'Treasure chest', w: 1, d: 1, charm: 6, level: 2, cost: 60 },
  banner: { name: 'Banner', w: 1, d: 1, charm: 5, level: 2, cost: 45, tall: 3.15 },
  bigrug: { name: 'Purple rug', w: 3, d: 3, charm: 9, level: 3, cost: 110, flat: true },
  orb: { name: 'Crystal ball', w: 1, d: 1, charm: 11, level: 3, cost: 140 },
  // in the back rooms, free at their level; cost is what older shops paid, and the price of a second cauldron
  cauldron: { name: 'Bubbling cauldron', w: 2, d: 2, level: 3, cost: 150, back: true },
  forge: { name: 'Forge', w: 3, d: 2, level: 5, cost: 260, back: true },
  hearth: { name: 'Fireplace', w: 3, d: 1, charm: 22, level: 4, cost: 380, tall: 3 },
  statue: { name: 'Knight statue', w: 1, d: 1, charm: 26, level: 6, cost: 600, tall: 3 },

  // Matching sets. wall: hangs on a wall with its middle y up; out is how far it
  // sticks out, low its bottom. tall (on any piece) is a height that could get in its way.
  dummy: { name: 'Training dummy', set: 'armory', w: 1, d: 1, charm: 6, level: 2, cost: 80, scale: 0.82 },
  crossed: { name: 'Crossed swords', set: 'armory', wall: true, w: 2, y: 2.9, out: 0.7, low: 2, charm: 7, level: 2, cost: 90 },
  tapestry: { name: 'Royal tapestry', set: 'armory', wall: true, w: 2.2, y: 2.75, out: 0.25, low: 1.2, charm: 9, level: 3, cost: 160 },
  anvil: { name: 'Anvil', set: 'armory', w: 1, d: 1, charm: 11, level: 4, cost: 220, scale: 0.8 },
  armor: { name: 'Suit of armor', set: 'armory', w: 1, d: 1, charm: 16, level: 5, cost: 450, tall: 3.2 },
  throne: { name: 'Throne', set: 'armory', w: 2, d: 2, charm: 30, level: 7, cost: 1200, tall: 3.3 },

  herbs: { name: 'Drying herbs', set: 'witch', wall: true, w: 2.25, y: 2.9, out: 0.45, low: 2.1, charm: 4, level: 1, cost: 35 },
  skull: { name: 'Skull and candles', set: 'witch', w: 1, d: 1, charm: 6, level: 2, cost: 70 },
  raven: { name: 'Raven', set: 'witch', w: 1, d: 1, charm: 9, level: 3, cost: 130, tall: 2.5 },
  shrooms: { name: 'Glowing mushrooms', set: 'witch', w: 1, d: 1, charm: 10, level: 3, cost: 170 },
  tomes: { name: 'Spellbook case', set: 'witch', w: 2, d: 1, charm: 14, level: 4, cost: 300, tall: 3.3 },
  moon: { name: 'Moon window', set: 'witch', wall: true, w: 2.45, y: 2.75, out: 0.25, low: 1.5, charm: 22, level: 6, cost: 700 },

  bear: { name: 'Bearskin rug', set: 'hall', w: 3, d: 2, charm: 7, level: 2, cost: 75, flat: true },
  kegs: { name: 'Ale kegs', set: 'hall', w: 2, d: 1, charm: 7, level: 2, cost: 90 },
  brazier: { name: 'Fire basket', set: 'hall', w: 1, d: 1, charm: 9, level: 3, cost: 140, tall: 2.2 },
  feast: { name: 'Feast table', set: 'hall', w: 3, d: 2, charm: 14, level: 4, cost: 320 },
  wheel: { name: 'Candle wheel', set: 'hall', wall: true, w: 1.9, y: 4.2, out: 2.2, low: 2.95, charm: 15, level: 5, cost: 420 },
  drake: { name: 'Dragon skull', set: 'hall', wall: true, w: 1.95, y: 3.1, out: 1.55, low: 2.05, charm: 32, level: 7, cost: 1300 },
};
// Having every piece of a set in the shop adds this much charm on top.
export const SETS = {
  armory: { name: 'Royal armory', charm: 25 },
  witch: { name: 'Witch’s den', charm: 25 },
  hall: { name: 'Great hall', charm: 25 },
};

export const WALLS = {
  plaster: { name: 'Plaster', color: 0xdcc49a, cost: 0 },
  sage: { name: 'Sage', color: 0x8fa77c, cost: 60 },
  rose: { name: 'Rose', color: 0xc98778, cost: 60 },
  sea: { name: 'Deep blue', color: 0x4a6f9a, cost: 90 },
  royal: { name: 'Royal purple', color: 0x765096, cost: 140 },
};
export const FLOORS = {
  oak: { name: 'Oak', color: 0x9c6842, cost: 0 },
  birch: { name: 'Birch', color: 0xc9a06c, cost: 80 },
  walnut: { name: 'Walnut', color: 0x67432f, cost: 80 },
  slate: { name: 'Slate tiles', color: 0x77788c, cost: 160, tiles: true },
};
export const PAINT_CHARM = 5;

export const ROOMS = [
  { w: 8, d: 7, rent: 8 },
  { w: 10, d: 8, rent: 20, cost: 250 },
  { w: 12, d: 9, rent: 40, cost: 750 },
  { w: 14, d: 11, rent: 80, cost: 2000 },
  { w: 17, d: 13, rent: 140, cost: 5000 },
];
export const TILL = { costs: [150, 500, 1400], serve: [3.4, 2.6, 1.9, 1.3] };
export const SIGN = { costs: [120, 450, 1300], more: 0.25 };

// The back room, for buying in bulk. size: how high crates are stacked.
export const STOCKROOM = [
  { cost: 220, w: 4, d: 5, holds: 40, size: 1, level: 2 },
  { cost: 800, w: 5, d: 6, holds: 100, size: 2 },
  { cost: 2400, w: 6, d: 7, holds: 220, size: 2 },
];

// Hired help, paid every night. Training them (levels 1-3) makes them better and dearer.
export const STAFF = {
  cashier: { name: 'Cashier', level: 2, hire: 120, train: [350, 1100], wage: [10, 22, 45], slow: [1.3, 1, 0.75],
    about: 'Serves a second customer beside you, so the line moves faster.',
    skill: ['Takes a little longer than you.', 'As quick as you are.', 'Quicker than you are.'] },
  stocker: { name: 'Stocker', level: 2, hire: 140, train: [400, 1200], wage: [10, 24, 50], carry: [3, 6, 12],
    about: 'Carries goods from your stockroom to the shelves, all day and overnight.',
    skill: ['Carries 3 goods a trip.', 'Carries 6 goods a trip.', 'Carries 12 goods a trip.'] },
  smith: { name: 'Blacksmith', level: 5, hire: 180, train: [500, 1500], wage: [12, 26, 55], days: [2, 1, 1],
    about: 'Makes armor at your forge from what the heroes bring home.',
    skill: ['Needs two days for an armor.', 'Needs one day for an armor.', 'Makes masterwork armor in one day, worth 25% more.'] },
};
export const SPARES = 5; // how many of each thing one tap keeps in the back
export const AUTO_WAIT = 10; // seconds the report stays up when the shop runs itself

// Fame needed for each level; level 8 is the royal shop.
export const LEVELS = [0, 14, 60, 170, 420, 900, 1800, 3400];
export const TITLES = ['Roadside stall', 'Village shop', 'Trusted trader', 'Town favorite', 'Guild supplier', 'Famous emporium', 'Wonder of the realm', 'Royal supplier'];

export const DAY_LENGTH = 90; // seconds
export const ARRIVAL = 8.5; // seconds between customers at level 1
export const START_GOLD = 160;
export const SELL_BACK = 0.75;

// The morning's rumor: these sell faster and for more.
export const NEWS = [
  { text: 'Swamp trolls on the north road', items: ['heal', 'sword', 'axe'] },
  { text: 'A tournament at the castle', items: ['round', 'crest', 'sword', 'hero'] },
  { text: 'Harvest feast tonight', items: ['ale'] },
  { text: 'Exam week at the mage academy', items: ['mana', 'wand', 'book', 'staff'] },
  { text: 'Poison mushrooms in the forest', items: ['cure', 'heal'] },
  { text: "The thieves' guild is recruiting", items: ['dagger', 'vanish', 'xbow'] },
  { text: 'A dragon was seen over the hills', items: ['dragon', 'hero', 'siege', 'heal', 'greataxe'] },
  { text: 'Deer season has opened', items: ['bow', 'xbow'] },
  { text: 'The midsummer dance is tonight', items: ['love', 'luck', 'ale'] },
  { text: 'The old crypt stands open', items: ['ghost', 'heal', 'round'] },
  { text: 'A collector of rare weapons is in town', items: ['fang', 'thorn', 'grave', 'frost', 'ember', 'storm'] },
  { text: 'Giants are throwing rocks again', items: ['might', 'feather', 'heal', 'greataxe'] },
];
export const NEWS_PAY = 1.3;

// Heroes you can back with gear from your shelves. likes: who they are as a customer
// (see fans above). dye: the clothes that change colour, as dress() takes it. When one is lost, the next name takes their place.
// They join one at a time as the shop levels up.
export const HEROES = {
  K: { class: 'Knight', level: 5, names: ['Bram', 'Odo', 'Petra', 'Aldric', 'Wenna'], dye: [0.93, 1, 0.12] },
  M: { class: 'Mage', level: 6, names: ['Mira', 'Fenwick', 'Isolde', 'Quill', 'Zephan'], dye: [0.45, 0.85, 0.5] },
  B: { class: 'Barbarian', level: 7, names: ['Torva', 'Grum', 'Hild', 'Skarn', 'Yrsa'], dye: [0.93, 1, 0.58] },
};
export const HERO_TITLES = [[0, 'the Hopeful'], [1, 'the Brave'], [3, 'the Renowned'], [6, 'the Legendary']]; // by wins
// One thing of each kind goes in a hero's bag.
export const SLOTS = { weapon: { name: 'Weapon', cats: ['weapon', 'long'] }, shield: { name: 'Shield', cats: ['shield'] }, magic: { name: 'Potion or magic', cats: ['potion', 'magic'] } };
// Teams. each: points for the company. share: how much of a teammate's own strength counts. mats: extra materials each carries.
// grim: with friends around, failures are less often for good, and then only one falls.
export const TEAM = { each: 6, share: 0.35, mats: 0.5, grim: 0.6 };
export const HERO = { perWin: 4, maxWin: 20, rest: 2, replace: 3, pull: 0.03, maxPull: 0.3, epic: 0.15, often: 0.75 };
// mats: what a winner brings home (a limp home still brings one).
// fee: what a hero needs for maps and bribes to hunt for a blueprint there instead of materials.
// base: chance to win with no help (percent). gold: your half. grim: how often a failure is for good.
export const PLACES = {
  woods: { name: 'Whispering Woods', level: 5, days: 1, base: 38, gold: [60, 110], fame: 6, grim: 0.12, likes: ['bow', 'cure', 'dagger', 'axe', 'feather', 'xbow', 'fang', 'thorn'],
    fee: 40, mats: { heartroot: [3, 5], bark: [2, 3] }, finds: ['bear', 'shrooms', 'raven'], find: 0.3, about: 'Wolves, bandits and very rude mushrooms.' },
  crypt: { name: 'The Old Crypt', level: 5, days: 2, base: 18, gold: [180, 320], fame: 18, grim: 0.3, likes: ['ghost', 'heal', 'round', 'sword', 'book', 'crest', 'wand', 'thorn', 'ember'],
    fee: 150, mats: { silk: [3, 5], eyeball: [2, 3] }, finds: ['skull', 'tomes', 'armor'], find: 0.35, about: 'The dead are restless, and they own jewelry.' },
  peak: { name: 'Dragon’s Peak', level: 6, days: 3, base: -25, gold: [900, 1600], fame: 60, grim: 0.45, likes: ['dragon', 'hero', 'siege', 'greataxe', 'fire', 'life', 'staff', 'might', 'grave', 'frost', 'storm'],
    fee: 500, mats: { dscale: [3, 5] }, finds: ['drake'], find: 0.5, about: 'One dragon. A mountain of gold. Good luck.' },
  // so hard that a hero needs armor from your forge to have a fair chance
  deep: { name: 'The Burning Deep', level: 7, days: 4, base: -65, gold: [2200, 3600], fame: 130, grim: 0.5, likes: ['frost', 'storm', 'life', 'dragon', 'grave', 'hero', 'feather'],
    mats: { hscale: [3, 5], core: [2, 3] }, finds: [], find: 0, about: 'Where the dragons are afraid to go. Send nobody without good armor.' },
};
// {g} is the gear that mattered most, {n} the hero.
export const TALES = {
  woods: {
    win: ['“Bandits! Six of them! Then I pulled out your {g}, and there were none.”', '“The wolves took one look at your {g} and went home.”', '“I got lost for a day. Then I found where the bandits hide their gold.”'],
    hurt: ['“A mushroom insulted me. I lost the fight, and your {g}.”', '“I ran from a bear. Your {g} did not run with me.”'],
    lost: ['“I found this in the woods, by a cold campfire. {n} was nowhere to be seen.”', '“The trees were whispering a name. It was {n}.”'],
  },
  crypt: {
    win: ['“The skeletons stood up. Your {g} sat them back down.”', '“There was a king down there. He did not need his crown anymore.”', '“It was dark and cold, and something kept giggling. Your {g} saved my life.”'],
    hurt: ['“The door closed behind me. I got out. Your {g} did not.”', '“A ghost went right through me. I still can’t feel my knees.”'],
    lost: ['“The crypt door is shut again. {n} went in. Nobody came out.”', '“There is a new name carved down there. {n}. I am sorry.”'],
  },
  peak: {
    win: ['“IT BREATHED FIRE. I had your {g}. I WON. Look at all this gold!”', '“They will sing about this day. They will sing about your {g} too.”'],
    hurt: ['“I saw the dragon. The dragon saw me. Your {g} melted.”', '“I rolled all the way down the mountain. I am alive. Mostly.”'],
    lost: ['“The whole peak was on fire last night. {n} was up there.”', '“I found one boot on the mountain, still smoking. It was {n}’s.”'],
  },
  deep: {
    win: ['“The floor was lava. I mean it. The FLOOR was LAVA. Your {g} got me across.”', '“Something huge was asleep down there. I took what I could carry, and I did not wake it.”', '“My boots melted. My eyebrows are gone. Best day of my life.”'],
    hurt: ['“I got as far as the gate. The gate was on fire. So was your {g}.”', '“It was too hot to breathe. I grabbed one thing and ran.”'],
    lost: ['“The ground shook for an hour last night. {n} was down there.”', '“The Deep gave back a helmet, and nothing else. It was {n}’s.”'],
  },
};

// Materials only heroes can find, and the armor a blacksmith makes from them.
// worth: a fair price. help: points of chance for the hero who wears it. fans: who comes to buy.
export const MATS = { heartroot: 'Heartroot', bark: 'Ironbark', silk: 'Ghost silk', eyeball: 'Watcher eye', dscale: 'Dragon scale', hscale: 'Hardened scale', core: 'Magma core' };
export const ARMOR = {
  rootbound: { name: 'Rootbound', level: 5, needs: { heartroot: 8, bark: 4 }, fee: 60, worth: 900, charm: 30, help: 12, fans: 'RH', about: 'Druid armor, grown around a living heart.', say: 'It smells like rain. I think it is growing.' },
  watchrobe: { name: 'Watcher’s Robe', level: 5, needs: { eyeball: 6, silk: 6 }, fee: 180, worth: 2200, charm: 45, help: 18, fans: 'M', about: 'A mage’s robe with six eyes. They never blink at once.', say: 'It sees everything. Even behind me. Especially behind me.' },
  dragonscale: { name: 'Red Dragonscale', level: 6, needs: { dscale: 10, heartroot: 4 }, fee: 450, worth: 5200, charm: 70, help: 26, fans: 'KB', about: 'A knight’s armor of overlapping scales, wings and all.', say: 'Let the dragon be afraid of ME for once.' },
  magmaheart: { name: 'Magmaheart', level: 7, needs: { hscale: 20, heartroot: 17, core: 12 }, fee: 1500, worth: 15000, charm: 120, help: 36, fans: 'KB', about: 'Black rock over living fire. Its heart still beats.', say: 'Is it supposed to be on fire? …I love it.' },
};
export const MASTER = 1.25, BUYER = 0.6; // what masterwork adds to the worth, and a buyer's chance a day
for (const [id, a] of Object.entries(ARMOR)) FURNITURE[id] = { name: a.name, made: id, w: 2, d: 1, charm: a.charm, cost: 0, tall: 3.1, scale: 0.85 };

// The rooms behind the shop stand far off to the side in the same scene; x is where they start.
export const BACK = { x: 300, forge: { type: 'forge', x: 306.9, z: 1.2, rot: 0 } };
