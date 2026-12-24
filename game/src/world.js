// The island itself: one seamless landmass with five regions, roads between landmarks, a
// river with bridges, and every prop the keeper can walk around. Terrain is painted once
// onto an offscreen canvas (water, beaches, region ground, roads, the volcano cone, the
// city hill terraces); houses, trees, bamboo and rocks are placed props drawn each frame
// in depth order. Collision keeps the keeper on land, out of the river except on bridges,
// and out of solid props.

import { WORLD, REGIONS, ROADS, RIVER, BRIDGES, LANTERNS } from './config.js';
import { makeRng, hashNoise, clamp, dist, distToSegment } from './random.js';

export const CAT_HOME = { x: 520, y: 920 };
export const BOAT_POS = { x: 3010, y: 2290 };
const TERRAIN_SCALE = 0.5;

/** The island outline: an ellipse with a wobbling coast so bays and headlands feel natural. */
export function landAmount(x, y) {
  const nx = (x - WORLD.width / 2) / 1660;
  const ny = (y - WORLD.height / 2) / 1160;
  const angle = Math.atan2(ny, nx);
  const wobble = 1 + 0.045 * Math.sin(angle * 3 + 1.2) + 0.03 * Math.sin(angle * 5);
  return (nx * nx + ny * ny) / (wobble * wobble);
}
export const isLand = (x, y) => landAmount(x, y) < 1;

export function regionAt(x, y) {
  if (dist(x, y, 2900, 640) < 640) return REGIONS[3];
  if (dist(x, y, 1800, 1240) < 580) return REGIONS[4];
  if (x < 1350) return y < 1350 ? REGIONS[1] : REGIONS[0];
  if (y > 1400) return REGIONS[2];
  return x < 2100 ? REGIONS[1] : REGIONS[3];
}

function nearRoad(x, y, margin) {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i += 1) {
      if (distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]) < margin) return true;
    }
  }
  return false;
}
function riverDistance(x, y) {
  let best = Infinity;
  for (let i = 0; i < RIVER.length - 1; i += 1) {
    best = Math.min(best, distToSegment(x, y, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]));
  }
  return best;
}
const onBridge = (x, y) => BRIDGES.some(([bx, by]) => dist(x, y, bx, by) < 86);

/** Can a circle of radius r stand at x,y? Water, the river and solid props say no. */
export function blocked(world, x, y, r) {
  if (!isLand(x, y) && !onBridge(x, y)) return true;
  if (riverDistance(x, y) < 40 && !onBridge(x, y)) return true;
  for (const solid of world.solids) {
    const rr = solid.r + r - 4;
    if (Math.abs(solid.x - x) < rr && Math.abs(solid.y - y) < rr && dist(x, y, solid.x, solid.y) < rr) return true;
  }
  return false;
}

/** Move with axis-separated collision so the keeper slides along walls and shores. */
export function moveWithCollision(world, body, dx, dy) {
  if (!blocked(world, body.x + dx, body.y, body.radius)) body.x += dx;
  if (!blocked(world, body.x, body.y + dy, body.radius)) body.y += dy;
  body.x = clamp(body.x, 60, WORLD.width - 60);
  body.y = clamp(body.y, 60, WORLD.height - 60);
}

function paintTerrain(rng) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width * TERRAIN_SCALE;
  canvas.height = WORLD.height * TERRAIN_SCALE;
  const c = canvas.getContext('2d');
  c.scale(TERRAIN_SCALE, TERRAIN_SCALE);

  const sea = c.createLinearGradient(0, 0, 0, WORLD.height);
  sea.addColorStop(0, '#2e6f8e');
  sea.addColorStop(0.55, '#2a7f9e');
  sea.addColorStop(1, '#1f5f7d');
  c.fillStyle = sea;
  c.fillRect(0, 0, WORLD.width, WORLD.height);
  c.strokeStyle = 'rgba(255,255,255,0.16)';
  c.lineWidth = 3;
  for (let i = 0; i < 260; i += 1) {
    const x = rng.range(0, WORLD.width), y = rng.range(0, WORLD.height), w = rng.range(26, 70);
    c.beginPath(); c.arc(x, y, w, Math.PI * 1.08, Math.PI * 1.55); c.stroke();
  }

  const coast = new Path2D();
  for (let i = 0; i <= 140; i += 1) {
    const a = (i / 140) * Math.PI * 2;
    const wobble = 1 + 0.045 * Math.sin(a * 3 + 1.2) + 0.03 * Math.sin(a * 5);
    const x = WORLD.width / 2 + Math.cos(a) * 1660 * wobble;
    const y = WORLD.height / 2 + Math.sin(a) * 1160 * wobble;
    if (i === 0) coast.moveTo(x, y); else coast.lineTo(x, y);
  }
  coast.closePath();
  c.fillStyle = '#e9d8a6';
  c.fill(coast);
  c.save();
  c.clip(coast);
  c.fillStyle = '#86b364';
  c.fillRect(0, 0, WORLD.width, WORLD.height);
  // Region ground as big soft blobs, then speckle patches for texture.
  for (const region of REGIONS) {
    const blob = c.createRadialGradient(region.x, region.y, 60, region.x, region.y, 900);
    blob.addColorStop(0, region.ground);
    blob.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = blob;
    c.fillRect(region.x - 920, region.y - 920, 1840, 1840);
  }
  for (let i = 0; i < 1500; i += 1) {
    const x = rng.range(120, WORLD.width - 120), y = rng.range(120, WORLD.height - 120);
    if (!isLand(x, y)) continue;
    const region = regionAt(x, y);
    c.fillStyle = hashNoise(x, y) > 0.5 ? region.dark : region.ground;
    c.globalAlpha = 0.35;
    c.beginPath();
    c.ellipse(x, y, rng.range(24, 90), rng.range(14, 44), rng.range(0, 3), 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  // Farm plots near the harbor and the city.
  for (let i = 0; i < 26; i += 1) {
    const base = i < 13 ? [980, 2050] : [1320, 1520];
    const x = base[0] + rng.range(-190, 190), y = base[1] + rng.range(-130, 130);
    c.fillStyle = ['#a9c46a', '#d9b45b', '#8fbf6f'][i % 3];
    c.globalAlpha = 0.8;
    c.fillRect(x, y, rng.range(70, 130), rng.range(42, 70));
  }
  c.globalAlpha = 1;
  // Salt pools: pale mirrors scattered over the flats.
  for (let i = 0; i < 34; i += 1) {
    const x = rng.range(2350, 3350), y = rng.range(1500, 2380);
    if (!isLand(x, y)) continue;
    c.fillStyle = i % 3 === 0 ? '#bfe3e6' : '#f4ecd8';
    c.beginPath();
    c.ellipse(x, y, rng.range(50, 150), rng.range(22, 60), rng.range(0, 3), 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(160,140,100,0.5)';
    c.lineWidth = 3;
    c.stroke();
  }
  // The dormant volcano: terraced cone, crater, cooled lava cracks.
  for (let ring = 9; ring >= 1; ring -= 1) {
    c.fillStyle = ring % 2 ? '#7d5f4c' : '#8f6f58';
    c.beginPath();
    c.ellipse(2960, 560, ring * 66, ring * 50, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#4a362c';
  c.beginPath(); c.ellipse(2960, 560, 86, 62, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ff7a33';
  c.beginPath(); c.ellipse(2960, 560, 40, 27, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,122,51,0.75)';
  c.lineWidth = 5;
  for (let i = 0; i < 7; i += 1) {
    const a = rng.range(0, Math.PI * 2);
    c.beginPath();
    c.moveTo(2960 + Math.cos(a) * 60, 560 + Math.sin(a) * 44);
    c.lineTo(2960 + Math.cos(a) * rng.range(200, 420), 560 + Math.sin(a) * rng.range(150, 320));
    c.stroke();
  }
  // Lantern City hill terraces.
  for (let ring = 6; ring >= 1; ring -= 1) {
    c.strokeStyle = ring % 2 ? 'rgba(90,120,60,0.55)' : 'rgba(240,220,170,0.4)';
    c.lineWidth = 16;
    c.beginPath();
    c.ellipse(1800, 1240, ring * 96, ring * 74, 0, 0, Math.PI * 2);
    c.stroke();
  }
  // Village plazas.
  for (const [x, y, r] of [[720, 1980, 190], [1800, 1280, 210], [760, 820, 120], [2880, 1960, 150], [2800, 800, 130]]) {
    c.fillStyle = 'rgba(233,216,180,0.85)';
    c.beginPath(); c.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(160,130,90,0.6)';
    c.lineWidth = 5;
    c.stroke();
  }
  // The river, then roads over it, then bridge planks on top.
  const strokePath = (points, width, style, dash) => {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.setLineDash(dash || []);
    c.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.stroke();
    c.setLineDash([]);
  };
  strokePath(RIVER, 96, '#c9b586');
  strokePath(RIVER, 78, '#3d93b5');
  strokePath(RIVER, 40, '#55aec9');
  for (const road of ROADS) {
    strokePath(road, 58, '#b99a68');
    strokePath(road, 46, '#e3cd9c');
    strokePath(road, 5, 'rgba(150,120,80,0.8)', [26, 30]);
  }
  for (const [bx, by] of BRIDGES) {
    c.save();
    c.translate(bx, by);
    c.rotate(0.5);
    c.fillStyle = '#8a623f';
    c.fillRect(-86, -34, 172, 68);
    c.fillStyle = '#a87c50';
    for (let i = -4; i <= 4; i += 1) c.fillRect(i * 19 - 7, -34, 14, 68);
    c.fillStyle = '#6e4c2e';
    c.fillRect(-86, -40, 172, 9);
    c.fillRect(-86, 31, 172, 9);
    c.restore();
  }
  // Harbor pier reaching into the bay.
  c.fillStyle = '#8a623f';
  c.fillRect(430, 2160, 240, 34);
  c.fillStyle = '#a87c50';
  for (let i = 0; i < 9; i += 1) c.fillRect(438 + i * 26, 2160, 16, 34);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 7;
  c.stroke(coast);
  return canvas;
}

function scatterProps(rng) {
  const props = [];
  const solids = [];
  const add = (kind, x, y, s, solidR, extra) => {
    const prop = { kind, x, y, s: s || 1, seed: rng.range(0, 100), ...(extra || {}) };
    props.push(prop);
    if (solidR) solids.push({ x, y, r: solidR });
    return prop;
  };
  const clear = (x, y, margin) =>
    isLand(x, y) && landAmount(x, y) < 0.93 && !nearRoad(x, y, margin || 62) &&
    riverDistance(x, y) > 84 && LANTERNS.every((l) => dist(x, y, l.x, l.y) > 96);

  // Houses: harbor cottages and city townhouses with warm roofs.
  const houseSpots = [];
  for (let i = 0; i < 15; i += 1) houseSpots.push([720 + rng.range(-260, 260), 1980 + rng.range(-200, 190), 'harbor']);
  for (let i = 0; i < 22; i += 1) {
    const a = rng.range(0, Math.PI * 2), r = rng.range(150, 430);
    houseSpots.push([1800 + Math.cos(a) * r, 1240 + Math.sin(a) * r * 0.78, 'city']);
  }
  for (let i = 0; i < 6; i += 1) houseSpots.push([2880 + rng.range(-220, 220), 1960 + rng.range(-170, 170), 'salt']);
  for (let i = 0; i < 5; i += 1) houseSpots.push([760 + rng.range(-200, 200), 820 + rng.range(-160, 160), 'bamboo']);
  for (let i = 0; i < 5; i += 1) houseSpots.push([2800 + rng.range(-190, 190), 800 + rng.range(-140, 150), 'volcano']);
  const roofs = ['#b5523c', '#c96f3f', '#9c4a56', '#7a5aa0', '#3f7a8c'];
  for (const [x, y, region] of houseSpots) {
    if (!clear(x, y, 58)) continue;
    add('house', x, y, rng.range(0.85, 1.3), 44, { roof: rng.pick(roofs), region });
  }
  // Market stalls and lantern strings in the city plaza.
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    add('stall', 1800 + Math.cos(a) * 150, 1280 + Math.sin(a) * 108, 1, 34, { roof: roofs[i % roofs.length] });
  }
  // Bamboo groves, broadleaf trees, pines, volcano rocks, salt spires, reeds.
  for (let i = 0; i < 240; i += 1) {
    const x = rng.range(260, 1500), y = rng.range(280, 1420);
    if (clear(x, y, 46) && regionAt(x, y).id === 'bamboo') add('bamboo', x, y, rng.range(0.8, 1.5), 15);
  }
  for (let i = 0; i < 230; i += 1) {
    const x = rng.range(200, WORLD.width - 200), y = rng.range(200, WORLD.height - 200);
    const region = regionAt(x, y).id;
    if (!clear(x, y, 48)) continue;
    if (region === 'harbor' || region === 'city') add(rng.chance(0.25) ? 'pine' : 'tree', x, y, rng.range(0.8, 1.45), 17);
    else if (region === 'volcano') add(rng.chance(0.7) ? 'rock' : 'pine', x, y, rng.range(0.8, 1.6), 24);
    else if (region === 'salt') add(rng.chance(0.75) ? 'saltspire' : 'rock', x, y, rng.range(0.7, 1.4), 18);
    else if (region === 'bamboo' && rng.chance(0.4)) add('tree', x, y, rng.range(0.9, 1.4), 17);
  }
  // Crates, barrels, wells and boats dress the villages.
  for (let i = 0; i < 46; i += 1) {
    const base = rng.pick([[720, 1980], [1800, 1280], [2880, 1960], [760, 820]]);
    const x = base[0] + rng.range(-240, 240), y = base[1] + rng.range(-170, 170);
    if (clear(x, y, 40)) add(rng.chance(0.5) ? 'crate' : 'barrel', x, y, rng.range(0.8, 1.2), 15);
  }
  add('well', 1800, 1280, 1.2, 30);
  add('well', 760, 1900, 1, 28);
  add('boat', 520, 2260, 1.1, 30, { angle: 0.4 });
  add('boat', 640, 2280, 0.9, 28, { angle: -0.3 });
  // Lantern posts light the roads; gates mark region entrances.
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i += 1) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.floor(dist(ax, ay, bx, by) / 300);
      for (let sIdx = 1; sIdx <= steps; sIdx += 1) {
        const t = sIdx / (steps + 1);
        const side = sIdx % 2 ? 44 : -44;
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
        add('post', ax + dx * t - (dy / len) * side, ay + dy * t + (dx / len) * side, 1, 9);
      }
    }
  }
  for (const [x, y] of [[1050, 1000], [1400, 1620], [2200, 1500], [2200, 1080], [700, 1600]]) {
    add('gate', x, y, 1, 0);
  }
  // The twelve paper lighthouses are solid landmarks.
  for (const lantern of LANTERNS) solids.push({ x: lantern.x, y: lantern.y, r: 34 });
  return { props, solids };
}

function scatterNodes(rng) {
  const nodes = [];
  const addNode = (item, x, y) => {
    if (isLand(x, y) && landAmount(x, y) < 0.95 && riverDistance(x, y) > 70) {
      nodes.push({ item, x, y, ready: true, timer: 0, seed: rng.range(0, 100) });
    }
  };
  for (let i = 0; i < 26; i += 1) addNode('bamboo', rng.range(330, 1350), rng.range(330, 1350));
  for (let i = 0; i < 18; i += 1) addNode('paper', rng.range(420, 1150), rng.range(1650, 2320));
  for (let i = 0; i < 10; i += 1) addNode('paper', rng.range(2050, 2450), rng.range(1050, 2100));
  for (let i = 0; i < 20; i += 1) addNode('salt', rng.range(2350, 3350), rng.range(1500, 2350));
  for (let i = 0; i < 14; i += 1) addNode('salt', rng.range(2400, 3350), rng.range(300, 1150));
  for (const [x, y] of [[720, 1980], [1800, 1280], [2880, 1960], [760, 820], [2800, 800]]) {
    for (let i = 0; i < 5; i += 1) addNode('oil', x + rng.range(-230, 230), y + rng.range(-160, 160));
  }
  return nodes;
}

/** Build the whole island: painted terrain, props, solids and harvest nodes. */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const terrain = paintTerrain(rng);
  const { props, solids } = scatterProps(rng);
  const nodes = scatterNodes(rng);
  props.sort((a, b) => a.y - b.y);
  return { terrain, terrainScale: TERRAIN_SCALE, props, solids, nodes };
}
