// Lanternwild tuning and world data: the island layout, its five regions, the twelve paper
// lighthouses, the six villagers and their side quests, crafting recipes and enemy stats.
// Everything here is plain data; the simulation in main.js and the renderer read it.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2600 };
export const SAVE_KEY = 'lanternwild.save.v1';
export const FONT = 'Georgia, "Times New Roman", serif';
export const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** One full day and night cycle, in seconds of play. */
export const DAY_SECONDS = 300;
/** The keeper walks, sprints, and swings the lantern staff at these rates. */
export const PLAYER = {
  radius: 16, walkSpeed: 235, sprintSpeed: 355, maxHealth: 100,
  attackCooldown: 0.34, attackRange: 86, attackArc: 1.9, attackDamage: 26,
  lightRadius: 210, interactRange: 78,
};
/** Lighting a paper lighthouse costs lamp oil; with too little oil it still works, slower. */
export const LIGHTING = { oilCost: 2, holdSeconds: 1.25, slowHoldSeconds: 3.2 };

export const REGIONS = [
  { id: 'harbor', name: 'Harbor Village', x: 720, y: 1980, ground: '#7fae5a', dark: '#67924a', accent: '#e8b04b' },
  { id: 'bamboo', name: 'Bamboo Forest', x: 760, y: 720, ground: '#4e8f57', dark: '#3c7445', accent: '#b7e39a' },
  { id: 'salt', name: 'Salt Flats', x: 2880, y: 1960, ground: '#e6ddc4', dark: '#d3c6a4', accent: '#7fc4c9' },
  { id: 'volcano', name: 'Dormant Volcano', x: 2900, y: 640, ground: '#8a6a58', dark: '#6f5344', accent: '#ff8a4a' },
  { id: 'city', name: 'Lantern City', x: 1800, y: 1240, ground: '#93b364', dark: '#7a9a50', accent: '#ffd166' },
];

/** The twelve paper lighthouses, in no required order. */
export const LANTERNS = [
  { name: 'Pier Lantern', region: 'harbor', x: 560, y: 2140 },
  { name: 'Harbor Light', region: 'harbor', x: 920, y: 1840 },
  { name: 'Bamboo Gate', region: 'bamboo', x: 1080, y: 1080 },
  { name: 'Deep Grove Light', region: 'bamboo', x: 620, y: 560 },
  { name: 'River Bend Lantern', region: 'city', x: 2250, y: 1560 },
  { name: 'Market Lantern', region: 'city', x: 1620, y: 1120 },
  { name: 'City Crown', region: 'city', x: 1830, y: 980 },
  { name: 'Hill Steps Light', region: 'city', x: 1990, y: 1420 },
  { name: 'Salt Mirror', region: 'salt', x: 2620, y: 1760 },
  { name: 'Brine Tower', region: 'salt', x: 3120, y: 2140 },
  { name: 'Ember Watch', region: 'volcano', x: 2560, y: 860 },
  { name: 'Ash Rim Light', region: 'volcano', x: 3060, y: 470 },
];

/** Roads between landmarks. The keeper, the map and the screenshots all follow these. */
export const ROADS = [
  [[720, 1980], [1050, 1800], [1400, 1620], [1800, 1400], [1830, 1240]],
  [[760, 820], [1050, 1000], [1400, 1120], [1720, 1180], [1830, 1240]],
  [[720, 1980], [700, 1600], [740, 1200], [760, 820]],
  [[1830, 1240], [2200, 1500], [2550, 1720], [2880, 1960]],
  [[1830, 1240], [2200, 1080], [2520, 900], [2820, 720]],
  [[2880, 1960], [2950, 1500], [2920, 1050], [2860, 720]],
  [[1400, 1620], [1900, 1900], [2400, 1980], [2880, 1960]],
  [[1400, 1120], [1900, 820], [2400, 760], [2820, 720]],
];
/** The river that runs from the volcano lake to the south sea, crossed by three bridges. */
export const RIVER = [[2660, 980], [2380, 1240], [2260, 1560], [2320, 1960], [2260, 2380]];
export const BRIDGES = [[2260, 1560], [2320, 1960], [2380, 1240]];

export const ITEMS = {
  oil: { name: 'Lamp Oil', color: '#ffb703', icon: 'oil' },
  paper: { name: 'Paper', color: '#f5ead2', icon: 'paper' },
  bamboo: { name: 'Bamboo', color: '#7bc96f', icon: 'bamboo' },
  salt: { name: 'Fire Salt', color: '#ff8a4a', icon: 'salt' },
};

export const RECIPES = [
  { id: 'lamp', name: 'Brighter Lamp', cost: { oil: 3, paper: 2 }, text: 'Your light radius grows. Craft up to 3 times.' },
  { id: 'shield', name: 'Paper Shield', cost: { paper: 4, bamboo: 2 }, text: 'A shield that soaks 40 damage. Craft again to repair.' },
  { id: 'flare', name: 'Signal Flare', cost: { salt: 2, oil: 1 }, text: 'Press K: a burst of light that scares and burns fog creatures.' },
  { id: 'tonic', name: 'Salt Tonic', cost: { salt: 1, paper: 1 }, text: 'Drink at once and mend 45 health.' },
];

export const ENEMY_TYPES = {
  wolf: { name: 'Fog Wolf', health: 52, speed: 168, damage: 11, radius: 20, range: 46, color: '#5b6b8c' },
  crow: { name: 'Ink Crow', health: 36, speed: 118, damage: 9, radius: 16, range: 330, color: '#2e2a4a' },
  statue: { name: 'Stone Statue', health: 170, speed: 52, damage: 22, radius: 27, range: 62, color: '#8d8577' },
};

/** Six villagers. Each has a home, a day post, dialogue, and one side quest. */
export const NPCS = [
  {
    id: 'mara', name: 'Mara the Ferryman', region: 'harbor', color: '#c75b39', home: [660, 2050], post: [600, 2080],
    lines: ['Keeper! The fog took the pier lights again last night.', 'I have a letter for Mayor Lumi in Lantern City. My knees say no, the road says yes.'],
    quest: 'letter', questTitle: 'A Letter for the Mayor',
    offer: 'Carry my letter to Mayor Lumi in Lantern City, up the hill road. She will pay you in lamp oil.',
    thanks: 'Lumi wrote back already? That woman lights up faster than her city.',
  },
  {
    id: 'fen', name: 'Old Fen', region: 'bamboo', color: '#4e7a4a', home: [820, 760], post: [700, 860],
    lines: ['Mind the bamboo, keeper. It whispers when the fog is near.', 'My cat Miso slipped into the deep grove. She answers to a kind voice and warm oil.'],
    quest: 'cat', questTitle: 'Miso in the Bamboo',
    offer: 'Find Miso in the Bamboo Forest and bring her back to me. Listen: she meows louder when you are close.',
    thanks: 'Miso! You smell of fog and bamboo. Thank you, keeper.',
  },
  {
    id: 'pippa', name: 'Pippa the Saltworker', region: 'salt', color: '#d9a441', home: [2830, 2050], post: [2960, 1900],
    lines: ['Salt in my boots, salt in my tea. The flats provide, keeper.', 'Our little boat is stranded on the south shore with a cracked hull.'],
    quest: 'boat', questTitle: 'The Stranded Boat',
    offer: 'Bring 3 Bamboo to mend our boat on the south shore, then push her out with me. I will share our oil.',
    thanks: 'She floats! The flats owe you a fair wind, keeper.',
  },
  {
    id: 'bram', name: 'Bram the Smith', region: 'volcano', color: '#8a4a3a', home: [2720, 760], post: [2800, 820],
    lines: ['The mountain sleeps, but my forge does not. Mind the ash.', 'Fire salt makes my steel sing. The statues up here guard the best crystals.'],
    quest: 'saltfetch', questTitle: 'Fire Salt for the Forge',
    offer: 'Bring me 3 Fire Salt from the flats or the ash fields. I will temper your staff and share my stores.',
    thanks: 'Good crystals. Your staff will bite deeper now, keeper.',
  },
  {
    id: 'lumi', name: 'Mayor Lumi', region: 'city', color: '#b03a5b', home: [1760, 1180], post: [1830, 1300],
    lines: ['Welcome to Lantern City, keeper. Every window here is a small promise.', 'When all twelve lights burn, we will hold the festival again.'],
    quest: 'paperfetch', questTitle: 'Paper for the Festival',
    offer: 'Bring me 4 Paper for festival lanterns. Reeds by the harbor and the river grow the best sheets.',
    thanks: 'Fine paper. The festival will remember your name, keeper.',
  },
  {
    id: 'tiko', name: 'Tiko the Courier', region: 'city', color: '#3a7ab0', home: [1920, 1340], post: [1700, 1420],
    lines: ['I run every road on this island. Fog cannot catch what will not slow down.', 'Race you to the Hill Steps Light, keeper. Loser carries the water buckets.'],
    quest: 'race', questTitle: 'Race to Hill Steps',
    offer: 'Race me from here to the Hill Steps Light. Touch the lantern post before I do and the oil is yours.',
    thanks: 'Fast feet, keeper. The island feels smaller with you on it.',
  },
];

export const PALETTE = {
  ink: '#1d2333', paper: '#f7ecd2', gold: '#ffd166', amber: '#ffb703',
  panel: 'rgba(24,28,44,0.88)', panelEdge: '#c9a86a', text: '#f7ecd2', muted: '#cbbf9f',
  health: '#e5534b', oil: '#ffb703', good: '#7bc96f', bad: '#ff7a66',
};
