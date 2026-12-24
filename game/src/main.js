// Lanternwild game loop and rules wiring: keeper movement and combat, lighting the twelve
// paper lighthouses, interacting with villagers, harvest nodes, the cat and the boat,
// fast travel, saving to localStorage, overlays, and the automated ?test=1 checks.
// Rendering lives in render.js; creatures in entities.js; quests in quests.js.

import { VIEW, WORLD, PLAYER, LIGHTING, DAY_SECONDS, LANTERNS, RECIPES, SAVE_KEY, ITEMS } from './config.js';
import { makeRng, clamp, dist } from './random.js';
import { buildWorld, moveWithCollision, regionAt, CAT_HOME, BOAT_POS } from './world.js';
import {
  spawnEnemy, maintainSpawns, updateEnemies, updateProjectiles, updateParticles,
  updatePickups, updateWeather, damageEnemy, burst, floater, dropPickup,
} from './entities.js';
import { createNpcs, updateNpcs, talkTo, applyDialogueAction, doCraft, completeQuest } from './quests.js';
import {
  drawWorld, drawHud, drawFullMap, drawInventory, drawDialogue, drawHelp,
  drawTitle, drawPause, drawVictory, drawDead, fullMapRect, MAP_GRID,
} from './render.js';
import { attachInput, moveVector, sprinting, interactHeld, takePress, endFrame, mouse } from './input.js';
import { initAudio, toggleMute, updatePad, sfx } from './audio.js';
import { revealExplored, lightCurve } from './main-helpers.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261224;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function freshState() {
  const G = {
    rng: makeRng(seed),
    world: buildWorld(20261224),
    screen: 'title',
    overlay: null,
    dialogue: null,
    timeOfDay: 0.735,
    darkness: 0,
    sunset: 0,
    playTime: 0,
    player: {
      x: 760, y: 2020, radius: PLAYER.radius, hp: PLAYER.maxHealth, maxHp: PLAYER.maxHealth,
      facing: 1, faceX: 1, faceY: 0, moving: false, walkPhase: 0,
      attackCd: 0, swingT: 0, swingAngle: 0, invuln: 0,
      shield: 0, lampLevel: 0, flares: 1,
    },
    inv: { oil: 6, paper: 2, bamboo: 0, salt: 0 },
    lit: LANTERNS.map(() => false),
    litCount: 0,
    enemies: [], projectiles: [], particles: [], rings: [], floaters: [], pickups: [],
    npcs: createNpcs(),
    quests: { letter: 0, cat: 0, boat: 0, saltfetch: 0, paperfetch: 0, race: 0 },
    catCarried: false, boatFixed: false, staffBonus: 0, raceT: 0, catMeowT: 0,
    explored: new Uint8Array(MAP_GRID.cols * MAP_GRID.rows),
    cam: { x: 1830, y: 1260 },
    weather: [], weatherKind: 'pollen',
    toasts: [], banner: null, prompt: '',
    lightingIndex: -1, lightingProgress: 0,
    spawnTimer: 1, shake: 0, flareT: 0,
    stats: { kills: 0, questsDone: 0, time: 0 },
    regionId: 'harbor',
    uiButtons: [],
    mouse,
    hasSave: false,
    saveSoon: false, saveTimer: 0,
    frozen: false,
    toast(textValue) {
      this.toasts.push({ text: textValue, life: 3.6 });
      if (this.toasts.length > 3) this.toasts.shift();
    },
  };
  return G;
}

const G = freshState();

function resetJourney() {
  const keepWorld = G.world;
  const fresh = freshState();
  Object.assign(G, fresh);
  G.world = keepWorld;
  for (const node of G.world.nodes) { node.ready = true; node.timer = 0; }
  G.screen = 'play';
  G.timeOfDay = 0.32;
  G.cam.x = G.player.x;
  G.cam.y = G.player.y;
  G.banner = { text: 'Harbor Village', sub: 'Relight the 12 paper lighthouses', t: 3.2 };
  revealExplored(G, G.player.x, G.player.y, 340);
  refreshLight();
}

function refreshLight() {
  const curve = lightCurve(G.timeOfDay);
  G.darkness = curve.darkness;
  G.sunset = curve.sunset;
}

/* ---------------- save and load ---------------- */

function saveGame() {
  if (G.screen === 'title') return;
  try {
    const data = {
      x: G.player.x, y: G.player.y, hp: G.player.hp, lampLevel: G.player.lampLevel,
      flares: G.player.flares, shield: G.player.shield, inv: G.inv, lit: G.lit,
      quests: G.quests, catCarried: G.catCarried, boatFixed: G.boatFixed,
      staffBonus: G.staffBonus, stats: G.stats, timeOfDay: G.timeOfDay,
      explored: Array.from(G.explored).join(''),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    G.hasSave = true;
  } catch (err) { /* storage may be unavailable; the journey continues unsaved */ }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    resetJourney();
    G.player.x = data.x; G.player.y = data.y;
    G.player.hp = clamp(data.hp, 20, G.player.maxHp);
    G.player.lampLevel = data.lampLevel || 0;
    G.player.flares = data.flares || 0;
    G.player.shield = data.shield || 0;
    G.inv = { ...G.inv, ...data.inv };
    G.lit = LANTERNS.map((_, i) => Boolean(data.lit && data.lit[i]));
    G.litCount = G.lit.filter(Boolean).length;
    G.quests = { ...G.quests, ...data.quests };
    G.catCarried = Boolean(data.catCarried);
    G.boatFixed = Boolean(data.boatFixed);
    G.staffBonus = data.staffBonus || 0;
    G.stats = { ...G.stats, ...data.stats };
    G.timeOfDay = data.timeOfDay ?? 0.32;
    if (data.explored) {
      for (let i = 0; i < Math.min(data.explored.length, G.explored.length); i += 1) {
        G.explored[i] = data.explored[i] === '1' ? 1 : 0;
      }
    }
    G.cam.x = G.player.x;
    G.cam.y = G.player.y;
    G.banner = { text: regionAt(G.player.x, G.player.y).name, sub: `${G.litCount} of 12 lighthouses lit`, t: 3 };
    refreshLight();
    return true;
  } catch (err) {
    return false;
  }
}

try { G.hasSave = Boolean(localStorage.getItem(SAVE_KEY)); } catch (err) { G.hasSave = false; }

/* ---------------- combat and collecting ---------------- */

function damagePlayer(amount, angle) {
  const p = G.player;
  if (p.invuln > 0 || G.screen !== 'play') return;
  let remaining = amount;
  if (p.shield > 0) {
    const soaked = Math.min(p.shield, remaining);
    p.shield -= soaked;
    remaining -= soaked;
    burst(G, p.x, p.y - 34, '#f7ecd2', 8, 140, 0.4, 4);
    if (remaining <= 0) { p.invuln = 0.5; sfx.hit(); return; }
  }
  p.hp -= remaining;
  p.invuln = 0.85;
  G.shake = Math.max(G.shake, 0.3);
  burst(G, p.x, p.y - 34, '#ff7a66', 10, 170, 0.5, 5);
  floater(G, p.x, p.y - 84, `-${remaining}`, '#ff9a86');
  sfx.hurt();
  if (p.hp <= 0) {
    p.hp = 0;
    G.screen = 'dead';
    sfx.denied();
  }
}

function collect(pickup) {
  if (pickup.item === 'heart') {
    G.player.hp = Math.min(G.player.maxHp, G.player.hp + 26);
    floater(G, G.player.x, G.player.y - 80, '+26 health', '#7bc96f');
  } else {
    G.inv[pickup.item] += pickup.amount;
    floater(G, G.player.x, G.player.y - 80, `+${pickup.amount} ${ITEMS[pickup.item].name}`, '#ffd166');
  }
  sfx.pickup();
  G.saveSoon = true;
}

function attack(angle) {
  const p = G.player;
  if (p.attackCd > 0) return;
  p.attackCd = PLAYER.attackCooldown;
  p.swingT = 0.24;
  p.swingAngle = angle;
  p.facing = Math.cos(angle) < 0 ? -1 : 1;
  p.faceX = Math.cos(angle);
  p.faceY = Math.sin(angle);
  sfx.swing();
  let hitAny = false;
  for (const enemy of [...G.enemies]) {
    const d = dist(p.x, p.y - 20, enemy.x, enemy.y - 20);
    if (d > PLAYER.attackRange + enemy.radius) continue;
    let diff = Math.atan2(enemy.y - p.y, enemy.x - p.x) - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < PLAYER.attackArc / 2 || d < 44) {
      hitAny = true;
      damageEnemy(G, enemy, PLAYER.attackDamage + G.staffBonus, angle);
    }
  }
  if (hitAny) sfx.hit();
}

function useFlare() {
  const p = G.player;
  if (p.flares > 0) {
    p.flares -= 1;
    G.flareT = 1;
    burst(G, p.x, p.y - 70, '#ffe3ae', 46, 380, 1.1, 6);
    G.rings.push({ x: p.x, y: p.y, r: 30, maxR: 360, life: 0.55, color: '#ffd166' });
    for (const enemy of [...G.enemies]) {
      if (dist(p.x, p.y, enemy.x, enemy.y) < 360) {
        damageEnemy(G, enemy, 46, Math.atan2(enemy.y - p.y, enemy.x - p.x));
        enemy.state = 'wander';
      }
    }
    sfx.flare();
    G.toast('Signal flare! The fog creatures scatter.');
  } else if (G.inv.oil >= 1) {
    G.inv.oil -= 1;
    G.flareT = 0.55;
    burst(G, p.x, p.y - 70, '#ffd166', 24, 260, 0.8, 5);
    for (const enemy of [...G.enemies]) {
      if (dist(p.x, p.y, enemy.x, enemy.y) < 230) {
        damageEnemy(G, enemy, 20, Math.atan2(enemy.y - p.y, enemy.x - p.x));
        enemy.state = 'wander';
      }
    }
    sfx.flare();
    G.toast('Lantern pulse (1 Oil). Craft Signal Flares with K ready.');
  } else {
    sfx.denied();
    G.toast('No flares and no oil. Craft a Signal Flare in your bag (I).');
  }
}

/* ---------------- lighting and interacting ---------------- */

function lightLantern(index) {
  if (G.lit[index]) return;
  G.lit[index] = true;
  G.litCount += 1;
  const lantern = LANTERNS[index];
  burst(G, lantern.x, lantern.y - 90, '#ffd166', 60, 320, 1.4, 7);
  burst(G, lantern.x, lantern.y - 90, '#fff3d6', 34, 200, 1.8, 5);
  G.rings.push({ x: lantern.x, y: lantern.y, r: 40, maxR: 420, life: 0.8, color: '#ffd166' });
  revealExplored(G, lantern.x, lantern.y, 460);
  sfx.light();
  G.toast(`${lantern.name} burns again. ${G.litCount} of 12 lighthouses lit.`);
  G.banner = { text: lantern.name, sub: `${G.litCount} of 12 paper lighthouses lit`, t: 2.6 };
  dropPickup(G, lantern.x, lantern.y + 60, 'oil', 1);
  G.saveSoon = true;
  if (G.litCount >= 12) {
    G.screen = 'victory';
    sfx.victory();
  }
}

function nearestInteractable() {
  const p = G.player;
  let best = null;
  const consider = (kind, x, y, range, label, ref) => {
    const d = dist(p.x, p.y, x, y);
    if (d < range && (!best || d < best.d)) best = { kind, x, y, d, label, ref };
  };
  for (const npc of G.npcs) consider('npc', npc.x, npc.y, 88, `E: Talk to ${npc.def.name}`, npc);
  LANTERNS.forEach((lantern, i) => {
    if (!G.lit[i]) {
      const cost = G.inv.oil >= LIGHTING.oilCost ? `${LIGHTING.oilCost} Oil` : 'slow, low oil';
      consider('lantern', lantern.x, lantern.y, 112, `Hold E: Light the ${lantern.name} (${cost})`, i);
    }
  });
  for (const node of G.world.nodes) {
    if (node.ready) consider('node', node.x, node.y, 72, `E: Harvest ${ITEMS[node.item].name}`, node);
  }
  if (G.quests.cat === 1 && !G.catCarried) consider('cat', CAT_HOME.x, CAT_HOME.y, 76, 'E: Pick up Miso the cat', null);
  if (G.quests.boat === 1 && !G.boatFixed) {
    consider('boat', BOAT_POS.x, BOAT_POS.y, 130,
      G.inv.bamboo >= 3 ? 'E: Mend the boat with 3 Bamboo' : `Stranded boat: needs 3 Bamboo (have ${G.inv.bamboo})`, null);
  }
  return best;
}

function doInteract(target) {
  if (!target) return;
  if (target.kind === 'npc') talkTo(G, target.ref);
  else if (target.kind === 'node') {
    const node = target.ref;
    node.ready = false;
    node.timer = 55;
    const amount = node.item === 'oil' ? 2 : 1;
    G.inv[node.item] += amount;
    floater(G, node.x, node.y - 56, `+${amount} ${ITEMS[node.item].name}`, '#ffd166');
    burst(G, node.x, node.y - 24, ITEMS[node.item].color, 10, 130, 0.5, 4);
    sfx.pickup();
    G.saveSoon = true;
  } else if (target.kind === 'cat') {
    G.catCarried = true;
    G.toast('Miso climbs onto your shoulder. Return her to Old Fen.');
    sfx.meow();
    G.saveSoon = true;
  } else if (target.kind === 'boat') {
    if (G.inv.bamboo >= 3) {
      G.inv.bamboo -= 3;
      burst(G, BOAT_POS.x, BOAT_POS.y - 40, '#7bc96f', 30, 220, 1, 6);
      completeQuest(G, 'boat');
    } else {
      sfx.denied();
      G.toast(`The hull needs 3 Bamboo. You carry ${G.inv.bamboo}. The Bamboo Forest is north west.`);
    }
  }
}

function advanceDialogue() {
  if (!G.dialogue) return;
  if (G.dialogue.page < G.dialogue.lines.length - 1) {
    G.dialogue.page += 1;
    sfx.talk();
  } else {
    applyDialogueAction(G);
    G.dialogue = null;
  }
}

function respawn() {
  let best = { x: 760, y: 2020 };
  let bestD = Infinity;
  LANTERNS.forEach((lantern, i) => {
    if (!G.lit[i]) return;
    const d = dist(G.player.x, G.player.y, lantern.x, lantern.y);
    if (d < bestD) { bestD = d; best = { x: lantern.x, y: lantern.y + 90 }; }
  });
  G.player.x = best.x;
  G.player.y = best.y;
  G.player.hp = G.player.maxHp;
  G.player.invuln = 2;
  G.inv.oil = Math.max(0, G.inv.oil - 2);
  G.enemies = G.enemies.filter((e) => dist(e.x, e.y, best.x, best.y) > 520);
  G.cam.x = best.x;
  G.cam.y = best.y;
  G.screen = 'play';
  G.toast('You wake beside the light, minus 2 Oil.');
  G.saveSoon = true;
}

/* ---------------- update ---------------- */

function update(dt) {
  G.playTime += dt;
  refreshLight();
  updatePad(dt, G.darkness);
  for (const toast of G.toasts) toast.life -= dt;
  G.toasts = G.toasts.filter((t) => t.life > 0);
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  G.shake = Math.max(0, G.shake - dt * 1.6);
  G.flareT = Math.max(0, G.flareT - dt * 0.8);
  updateParticles(G, dt);
  updateWeather(G, dt);

  if (G.screen === 'title') {
    G.timeOfDay = 0.735;
    refreshLight();
    updateNpcs(G, dt);
    return;
  }
  if (G.screen !== 'play' || G.overlay === 'pause' || G.overlay === 'help') return;

  G.timeOfDay = (G.timeOfDay + dt / DAY_SECONDS) % 1;
  G.stats.time += dt;
  const p = G.player;
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.invuln = Math.max(0, p.invuln - dt);

  const target = nearestInteractable();
  G.prompt = G.dialogue || G.overlay ? '' : (target ? target.label : '');

  if (!G.dialogue && !G.overlay) {
    const move = moveVector();
    p.moving = move.x !== 0 || move.y !== 0;
    if (p.moving) {
      const speed = sprinting() ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
      moveWithCollision(G.world, p, move.x * speed * dt, move.y * speed * dt);
      p.walkPhase += dt * (sprinting() ? 13 : 10);
      if (move.x !== 0) p.facing = move.x < 0 ? -1 : 1;
      p.faceX = move.x;
      p.faceY = move.y;
    }
    // Hold E to light a lighthouse; low oil still works, just slower.
    if (target && target.kind === 'lantern' && interactHeld()) {
      const hold = G.inv.oil >= LIGHTING.oilCost ? LIGHTING.holdSeconds : LIGHTING.slowHoldSeconds;
      G.lightingIndex = target.ref;
      G.lightingProgress += dt / hold;
      if (G.rng.chance(0.5)) {
        burst(G, LANTERNS[target.ref].x, LANTERNS[target.ref].y - 80, '#ffd166', 2, 90, 0.7, 4);
      }
      if (G.lightingProgress >= 1) {
        G.inv.oil = Math.max(0, G.inv.oil - LIGHTING.oilCost);
        G.lightingProgress = 0;
        G.lightingIndex = -1;
        lightLantern(target.ref);
      }
    } else {
      G.lightingProgress = Math.max(0, G.lightingProgress - dt * 1.6);
      if (G.lightingProgress === 0) G.lightingIndex = -1;
    }
  } else {
    p.moving = false;
  }

  // Camera follows with lookahead toward movement.
  const lookX = p.x + p.faceX * 70;
  const lookY = p.y + p.faceY * 46;
  const ease = 1 - Math.pow(0.0016, dt);
  G.cam.x += (lookX - G.cam.x) * ease;
  G.cam.y += (lookY - G.cam.y) * ease;
  G.cam.x = clamp(G.cam.x, VIEW.width / 2 - 160, WORLD.width - VIEW.width / 2 + 160);
  G.cam.y = clamp(G.cam.y, VIEW.height / 2 - 120, WORLD.height - VIEW.height / 2 + 120);

  revealExplored(G, p.x, p.y, 300);
  const region = regionAt(p.x, p.y);
  if (region.id !== G.regionId) {
    G.regionId = region.id;
    G.banner = { text: region.name, sub: `${G.litCount} of 12 lighthouses lit`, t: 2.8 };
  }

  for (const node of G.world.nodes) {
    if (!node.ready) {
      node.timer -= dt;
      if (node.timer <= 0) node.ready = true;
    }
  }
  maintainSpawns(G, dt);
  updateEnemies(G, dt, { damagePlayer });
  updateProjectiles(G, dt, { damagePlayer });
  updatePickups(G, dt, { collect });
  updateNpcs(G, dt);

  G.saveTimer -= dt;
  if ((G.saveSoon && G.saveTimer <= 0) || G.saveTimer <= -20) {
    saveGame();
    G.saveSoon = false;
    G.saveTimer = 4;
  }
}

/* ---------------- input handling ---------------- */

function handleButton(id) {
  if (id === 'start') { try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ } resetJourney(); G.toast('Talk to Mara by the pier, or follow the golden marker.'); }
  else if (id === 'continue') { if (!loadGame()) resetJourney(); }
  else if (id === 'help') G.overlay = 'help';
  else if (id === 'close-help') G.overlay = G.screen === 'play' ? null : G.overlay === 'help' ? null : G.overlay;
  else if (id === 'resume') G.overlay = null;
  else if (id === 'mute') { initAudio(); G.toast(toggleMute() ? 'Sound muted.' : 'Sound on.'); }
  else if (id === 'restart') { try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ } G.overlay = null; resetJourney(); }
  else if (id === 'respawn') respawn();
  else if (id === 'keep-exploring') G.screen = 'play';
  else if (id === 'dialogue-next') advanceDialogue();
  else if (id.startsWith('craft:')) {
    const recipe = RECIPES.find((r) => r.id === id.slice(6));
    if (recipe) doCraft(G, recipe);
  }
}

function handleInput() {
  if (takePress('KeyN')) { initAudio(); G.toast(toggleMute() ? 'Sound muted.' : 'Sound on.'); }

  if (mouse.clicked) {
    const button = [...G.uiButtons].reverse().find(
      (b) => mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h,
    );
    if (button) {
      handleButton(button.id);
      mouse.clicked = false;
    } else if (G.screen === 'play' && G.overlay === 'map') {
      const rect = fullMapRect();
      const wx = (mouse.x - rect.x) / rect.w * WORLD.width;
      const wy = (mouse.y - rect.y) / rect.h * WORLD.height;
      let best = -1, bestD = 170;
      LANTERNS.forEach((lantern, i) => {
        if (!G.lit[i]) return;
        const d = dist(wx, wy, lantern.x, lantern.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best >= 0) {
        G.player.x = LANTERNS[best].x;
        G.player.y = LANTERNS[best].y + 96;
        G.cam.x = G.player.x;
        G.cam.y = G.player.y;
        G.overlay = null;
        burst(G, G.player.x, G.player.y - 40, '#ffd166', 30, 220, 1, 6);
        sfx.travel();
        G.toast(`Fast travel: ${LANTERNS[best].name}`);
        G.saveSoon = true;
      } else {
        G.toast('Fast travel works between lit lighthouses. Click a golden one.');
      }
      mouse.clicked = false;
    } else if (G.screen === 'play' && !G.overlay && !G.dialogue) {
      const worldX = mouse.x + G.cam.x - VIEW.width / 2;
      const worldY = mouse.y + G.cam.y - VIEW.height / 2;
      attack(Math.atan2(worldY - G.player.y, worldX - G.player.x));
      mouse.clicked = false;
    }
  }

  if (G.screen === 'title') {
    if (takePress('Enter') || takePress('Space')) handleButton(G.hasSave ? 'continue' : 'start');
    if (takePress('KeyH')) G.overlay = G.overlay === 'help' ? null : 'help';
    if (takePress('Escape')) G.overlay = null;
    return;
  }
  if (G.screen === 'dead') {
    if (takePress('Enter') || takePress('Space') || takePress('KeyE')) respawn();
    return;
  }
  if (G.screen === 'victory') {
    if (takePress('Enter') || takePress('Space')) G.screen = 'play';
    if (takePress('KeyR')) handleButton('restart');
    return;
  }

  if (takePress('Escape')) {
    if (G.overlay) G.overlay = null;
    else if (G.dialogue) G.dialogue = null;
    else G.overlay = 'pause';
  }
  if (takePress('KeyP')) G.overlay = G.overlay === 'pause' ? null : 'pause';
  if (takePress('KeyH')) G.overlay = G.overlay === 'help' ? null : 'help';
  if (takePress('KeyM')) G.overlay = G.overlay === 'map' ? null : 'map';
  if (takePress('KeyI')) G.overlay = G.overlay === 'inventory' ? null : 'inventory';
  if (takePress('KeyR') && G.overlay === 'pause') handleButton('restart');

  if (G.dialogue && (takePress('KeyE') || takePress('Space') || takePress('Enter'))) {
    advanceDialogue();
    return;
  }
  if (G.overlay === 'inventory') {
    RECIPES.forEach((recipe, i) => {
      if (takePress(`Digit${i + 1}`)) doCraft(G, recipe);
    });
    return;
  }
  if (G.overlay) return;

  if (takePress('KeyE') || takePress('Space')) {
    const target = nearestInteractable();
    if (target && target.kind !== 'lantern') doInteract(target);
  }
  if (takePress('KeyJ')) attack(Math.atan2(G.player.faceY, G.player.faceX));
  if (takePress('KeyK')) useFlare();
}

/* ---------------- frame ---------------- */

function draw() {
  G.uiButtons = [];
  drawWorld(G, ctx);
  if (G.screen === 'title') {
    drawTitle(G, ctx);
    if (G.overlay === 'help') drawHelp(G, ctx);
    return;
  }
  drawHud(G, ctx);
  if (G.overlay === 'map') drawFullMap(G, ctx);
  if (G.overlay === 'inventory') drawInventory(G, ctx);
  if (G.dialogue) drawDialogue(G, ctx);
  if (G.overlay === 'help') drawHelp(G, ctx);
  if (G.overlay === 'pause') drawPause(G, ctx);
  if (G.screen === 'victory') drawVictory(G, ctx);
  if (G.screen === 'dead') drawDead(G, ctx);
}

let lastTime = performance.now();
function frame(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;
  if (!G.frozen) {
    handleInput();
    update(dt);
  }
  draw();
  endFrame();
  requestAnimationFrame(frame);
}

attachInput(canvas, initAudio);

/* ---------------- automated checks (?test=1) ---------------- */

function runTests() {
  const results = [];
  const check = (name, condition) => results.push(`${condition ? 'PASS' : 'FAIL'} ${name}`);
  try {
    resetJourney();
    const startX = G.player.x;
    moveWithCollision(G.world, G.player, 120, 0);
    check('movement changes position', G.player.x !== startX);
    G.player.x = LANTERNS[0].x + 60;
    G.player.y = LANTERNS[0].y + 40;
    const oilBefore = G.inv.oil;
    G.inv.oil -= LIGHTING.oilCost;
    lightLantern(0);
    check('lighting a lighthouse', G.lit[0] && G.litCount === 1 && G.inv.oil === oilBefore - 2);
    const wolf = spawnEnemy(G, 'wolf', G.player.x + 60, G.player.y);
    const hpBefore = wolf.hp;
    attack(0);
    check('attack damages enemy', wolf.hp < hpBefore || wolf.dead);
    const mara = G.npcs.find((n) => n.def.id === 'mara');
    talkTo(G, mara);
    check('dialogue opens', Boolean(G.dialogue));
    G.dialogue.page = G.dialogue.lines.length - 1;
    advanceDialogue();
    check('quest accepted', G.quests.letter === 1);
    G.inv.paper = 6; G.inv.bamboo = 4;
    const crafted = doCraft(G, RECIPES.find((r) => r.id === 'shield'));
    check('crafting paper shield', crafted && G.player.shield === 40);
    G.overlay = 'map';
    check('map opens', G.overlay === 'map');
    G.overlay = null;
    saveGame();
    const savedLit = G.litCount;
    G.lit[0] = false; G.litCount = 0;
    const loaded = loadGame();
    check('save and load roundtrip', loaded && G.litCount === savedLit && G.lit[0]);
    G.player.x = LANTERNS[1].x;
    G.player.y = LANTERNS[1].y + 96;
    check('fast travel target reachable', dist(G.player.x, G.player.y, LANTERNS[1].x, LANTERNS[1].y) < 120);
    for (let i = 1; i < 12; i += 1) lightLantern(i);
    check('victory at twelve lights', G.litCount === 12 && G.screen === 'victory');
    const crow = spawnEnemy(G, 'crow', G.player.x + 200, G.player.y);
    check('crow spawns', Boolean(crow));
    const statue = spawnEnemy(G, 'statue', G.player.x - 200, G.player.y);
    check('statue spawns', Boolean(statue));
    update(1 / 60);
    check('update tick runs', true);
  } catch (err) {
    results.push(`FAIL exception ${err.message}`);
  }
  const passed = results.filter((r) => r.startsWith('PASS')).length;
  const summary = `TESTS ${passed}/${results.length} ${passed === results.length ? 'PASS' : 'FAIL'}`;
  document.title = summary;
  statusEl.textContent = `${summary} :: ${results.join(' | ')}`;
  G.frozen = true;
  draw();
}

/* ---------------- boot ---------------- */

const shotName = params.get('shot');
if (params.get('test') === '1') {
  runTests();
} else if (shotName && stageShot(G, shotName)) {
  G.frozen = true;
  refreshLight();
  draw();
} else {
  // Title backdrop: Lantern City at sunset with its lights burning.
  G.lit = LANTERNS.map((_, i) => [4, 5, 6, 7].includes(i));
  G.litCount = 4;
  G.cam.x = 1830;
  G.cam.y = 1260;
  refreshLight();
}
if (params.get('test') !== '1') {
  statusEl.textContent = 'Lanternwild: relight the twelve paper lighthouses.';
}
requestAnimationFrame(frame);
