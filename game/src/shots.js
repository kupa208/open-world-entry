// Deterministic screenshot scenes behind ?shot=cover|night|map|volcano|title|victory.
// Each scene stages the real game state (lit lighthouses, villagers, creatures, quests,
// explored map, weather) and freezes it, so the same seed always frames the same shot:
// the cover sells the open world, night shows the fog and light, the map shows the route
// and landmarks, and the volcano shows dialogue, crafting and the ash fields.

import { LANTERNS, ROADS } from './config.js';
import { spawnEnemy, burst, dropPickup } from './entities.js';
import { talkTo } from './quests.js';
import { revealExplored } from './main-helpers.js';

function setLit(G, indexes) {
  G.lit = LANTERNS.map((_, i) => indexes.includes(i));
  G.litCount = indexes.length;
}

function placePlayer(G, x, y, facing) {
  G.player.x = x;
  G.player.y = y;
  G.player.facing = facing || 1;
  G.player.faceX = facing || 1;
  G.player.faceY = 0.25;
  G.cam.x = x;
  G.cam.y = y;
}

function placeNpc(G, id, x, y, facing) {
  const npc = G.npcs.find((n) => n.def.id === id);
  npc.x = x; npc.y = y; npc.tx = x; npc.ty = y;
  npc.facing = facing || 1;
  return npc;
}

function fillWeather(G, kind, count) {
  G.weather = [];
  for (let i = 0; i < count; i += 1) {
    G.weather.push({
      kind, x: G.rng.range(0, 1280), y: G.rng.range(0, 720),
      vx: -30, vy: kind === 'saltrain' ? 400 : 40,
      size: G.rng.range(2, 5), phase: G.rng.range(0, 6),
    });
  }
  G.weatherKind = kind;
}

function revealRoads(G) {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i += 1) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 90);
      for (let s = 0; s <= steps; s += 1) {
        revealExplored(G, ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps, 250);
      }
    }
  }
}

/** Stage one named scene on a fresh game state. Returns true when the name is known. */
export function stageShot(G, name) {
  G.screen = 'play';
  G.overlay = null;
  G.dialogue = null;
  G.playTime = 42.6;
  G.stats.time = 754;
  G.player.hp = 86;
  G.inv = { oil: 9, paper: 6, bamboo: 5, salt: 4 };
  G.player.flares = 2;
  G.player.lampLevel = 1;
  G.player.shield = 40;
  G.toasts = [];
  G.banner = null;
  G.enemies = [];
  G.pickups = [];
  G.particles = [];

  if (name === 'cover') {
    G.timeOfDay = 0.735;
    setLit(G, [1, 4, 5, 6, 7]);
    placePlayer(G, 1776, 1568, 1);
    G.cam.x = 1860;
    G.cam.y = 1320;
    placeNpc(G, 'lumi', 1648, 1486, 1);
    placeNpc(G, 'tiko', 1906, 1648, -1);
    spawnEnemy(G, 'wolf', 1518, 1560);
    dropPickup(G, 1930, 1460, 'oil', 1);
    dropPickup(G, 1760, 1590, 'paper', 1);
    revealRoads(G);
    revealExplored(G, 1800, 1240, 620);
    revealExplored(G, 720, 1980, 520);
    G.banner = { text: 'Lantern City', sub: 'Relight the 12 paper lighthouses', t: 2.4 };
    fillWeather(G, 'firefly', 42);
    burst(G, G.player.x + 30, G.player.y - 90, '#ffd166', 14, 90, 1.4, 4);
    return true;
  }
  if (name === 'night') {
    G.timeOfDay = 0.015;
    setLit(G, [2, 3, 5, 6]);
    placePlayer(G, 1006, 1226, -1);
    G.cam.x = 1040;
    G.cam.y = 1060;
    placeNpc(G, 'fen', 1130, 1252, -1);
    spawnEnemy(G, 'wolf', 842, 1310);
    spawnEnemy(G, 'wolf', 1244, 1210);
    spawnEnemy(G, 'crow', 1218, 980);
    G.flareT = 0.16;
    revealExplored(G, 760, 820, 620);
    revealExplored(G, 1080, 1080, 460);
    revealExplored(G, 720, 1980, 420);
    G.toasts = [{ text: 'Night fog: stay inside your lantern light', life: 3 }];
    fillWeather(G, 'leaf', 64);
    burst(G, G.player.x, G.player.y - 70, '#ffe3ae', 30, 260, 1.2, 5);
    return true;
  }
  if (name === 'map') {
    G.timeOfDay = 0.46;
    setLit(G, [0, 1, 2, 4, 5, 6, 7]);
    placePlayer(G, 1830, 1380, 1);
    G.quests.cat = 1;
    revealRoads(G);
    for (const [x, y] of [[720, 1980], [760, 820], [1800, 1240], [2880, 1960], [2900, 700]]) {
      revealExplored(G, x, y, 640);
    }
    G.overlay = 'map';
    fillWeather(G, 'pollen', 20);
    return true;
  }
  if (name === 'volcano') {
    G.timeOfDay = 0.67;
    setLit(G, [1, 5, 6, 10]);
    placePlayer(G, 2696, 884, 1);
    G.cam.x = 2760;
    G.cam.y = 820;
    const bram = placeNpc(G, 'bram', 2796, 856, -1);
    G.quests.saltfetch = 1;
    spawnEnemy(G, 'statue', 2470, 1010);
    spawnEnemy(G, 'crow', 2380, 730);
    revealRoads(G);
    revealExplored(G, 2900, 700, 620);
    talkTo(G, bram);
    G.dialogue.page = G.dialogue.lines.length - 1;
    G.overlay = 'inventory';
    fillWeather(G, 'ash', 80);
    return true;
  }
  if (name === 'victory') {
    G.timeOfDay = 0.8;
    setLit(G, LANTERNS.map((_, i) => i));
    placePlayer(G, 1830, 1400, 1);
    G.stats.questsDone = 5;
    G.stats.kills = 37;
    revealRoads(G);
    G.screen = 'victory';
    fillWeather(G, 'firefly', 60);
    return true;
  }
  if (name === 'title') {
    G.timeOfDay = 0.735;
    setLit(G, [4, 5, 6, 7]);
    placePlayer(G, 1830, 1400, 1);
    G.cam.x = 1830;
    G.cam.y = 1260;
    G.screen = 'title';
    fillWeather(G, 'firefly', 42);
    return true;
  }
  return false;
}
