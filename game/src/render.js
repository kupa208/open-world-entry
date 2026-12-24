// All drawing: the painted island, depth sorted props and characters, paper lighthouses
// with light pillars, the day and night light pass, weather, HUD, fog of war minimap,
// full map with fast travel, inventory and crafting, dialogue, title and victory screens.
// Every sprite is original canvas art drawn from shapes; there are no image files.

import { VIEW, WORLD, REGIONS, LANTERNS, ROADS, ITEMS, RECIPES, PALETTE, FONT, SANS } from './config.js';
import { clamp, dist, hashNoise } from './random.js';
import { regionAt, isLand, CAT_HOME, BOAT_POS } from './world.js';
import { questTarget, canCraft } from './quests.js';
import { isMuted } from './audio.js';

const lightCanvas = document.createElement('canvas');
lightCanvas.width = VIEW.width;
lightCanvas.height = VIEW.height;

export function panel(c, x, y, w, h, alpha) {
  c.fillStyle = alpha !== undefined ? `rgba(24,28,44,${alpha})` : PALETTE.panel;
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(x, y, w, h, 14);
  c.fill();
  c.stroke();
}

function text(c, str, x, y, size, color, align, font, weight) {
  c.fillStyle = color || PALETTE.text;
  c.font = `${weight || ''} ${size}px ${font || SANS}`.trim();
  c.textAlign = align || 'left';
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
}

function wrap(c, str, x, y, maxWidth, lineHeight, size, color) {
  c.font = `${size}px ${SANS}`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (c.measureText(trial).width > maxWidth && line) {
      text(c, line, x, yy, size, color);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) text(c, line, x, yy, size, color);
  return yy + lineHeight;
}

function button(G, c, id, x, y, w, h, label, primary) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  c.fillStyle = primary ? (hover ? '#ffcf6e' : '#f2b64b') : (hover ? 'rgba(70,78,110,0.95)' : 'rgba(40,46,70,0.92)');
  c.strokeStyle = primary ? '#8a5a1e' : PALETTE.panelEdge;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(x, y, w, h, 10);
  c.fill();
  c.stroke();
  text(c, label, x + w / 2, y + h / 2 + 1, 19, primary ? '#3a2a10' : PALETTE.text, 'center', SANS, 'bold');
  G.uiButtons.push({ id, x, y, w, h });
}

function shadow(c, x, y, rx) {
  c.fillStyle = 'rgba(20,30,20,0.28)';
  c.beginPath();
  c.ellipse(x, y, rx, rx * 0.36, 0, 0, Math.PI * 2);
  c.fill();
}

function glow(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

/* ---------------- props ---------------- */

function drawHouse(c, prop, G) {
  const { x, y, s } = prop;
  const w = 92 * s, h = 64 * s;
  shadow(c, x, y + h * 0.42, w * 0.62);
  c.fillStyle = '#f0e2c4';
  c.fillRect(x - w / 2, y - h / 2, w, h);
  c.fillStyle = '#e2d0ac';
  c.fillRect(x - w / 2, y + h * 0.18, w, h * 0.32);
  c.fillStyle = prop.roof;
  c.beginPath();
  c.moveTo(x - w * 0.62, y - h * 0.32);
  c.lineTo(x, y - h * 1.02);
  c.lineTo(x + w * 0.62, y - h * 0.32);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.22)';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#6e4c2e';
  c.fillRect(x - 11 * s, y + h * 0.02, 22 * s, h * 0.48);
  const lit = G.darkness > 0.25;
  c.fillStyle = lit ? '#ffd166' : '#7fa8b8';
  c.fillRect(x - w * 0.38, y - h * 0.08, 17 * s, 19 * s);
  c.fillRect(x + w * 0.24, y - h * 0.08, 17 * s, 19 * s);
  if (lit) glow(c, x, y, 74 * s, 'rgba(255,190,90,0.55)', 0.5);
  // Chimney smoke, drifting with time.
  c.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 3; i += 1) {
    const t = (G.playTime * 0.24 + prop.seed * 0.13 + i / 3) % 1;
    c.globalAlpha = 0.5 * (1 - t);
    c.beginPath();
    c.arc(x + w * 0.3 + t * 22, y - h * 0.95 - t * 46, 6 + t * 11, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

function drawTree(c, prop, pine) {
  const { x, y, s } = prop;
  shadow(c, x, y + 8, 30 * s);
  c.fillStyle = '#6e4c2e';
  c.fillRect(x - 5 * s, y - 18 * s, 10 * s, 26 * s);
  if (pine) {
    for (let i = 0; i < 3; i += 1) {
      c.fillStyle = ['#2f6b46', '#387a50', '#428a5a'][i];
      const w = (44 - i * 11) * s, top = y - (34 + i * 26) * s;
      c.beginPath();
      c.moveTo(x - w, top + 34 * s);
      c.lineTo(x, top);
      c.lineTo(x + w, top + 34 * s);
      c.closePath();
      c.fill();
    }
  } else {
    const greens = ['#3f7d44', '#4c9150', '#5da75c'];
    for (let i = 0; i < 5; i += 1) {
      const a = prop.seed + i * 1.26;
      c.fillStyle = greens[i % 3];
      c.beginPath();
      c.arc(x + Math.cos(a) * 20 * s, y - 44 * s + Math.sin(a) * 13 * s, (24 - (i % 2) * 5) * s, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#79bd6e';
    c.beginPath();
    c.arc(x - 8 * s, y - 58 * s, 15 * s, 0, Math.PI * 2);
    c.fill();
  }
}

function drawBamboo(c, prop, G) {
  const { x, y, s } = prop;
  shadow(c, x, y + 6, 26 * s);
  for (let i = 0; i < 6; i += 1) {
    const off = (hashNoise(prop.seed, i) - 0.5) * 44 * s;
    const h = (78 + hashNoise(i, prop.seed) * 52) * s;
    const sway = Math.sin(G.playTime * 1.4 + prop.seed + i) * 4;
    c.strokeStyle = i % 2 ? '#5da75c' : '#4c9150';
    c.lineWidth = 6 * s;
    c.beginPath();
    c.moveTo(x + off, y);
    c.quadraticCurveTo(x + off + sway * 0.4, y - h * 0.6, x + off + sway, y - h);
    c.stroke();
    c.strokeStyle = '#79bd6e';
    c.lineWidth = 3 * s;
    for (let leaf = 0; leaf < 3; leaf += 1) {
      const ly = y - h * (0.62 + leaf * 0.16);
      c.beginPath();
      c.moveTo(x + off + sway * 0.7, ly);
      c.lineTo(x + off + sway + (leaf % 2 ? 22 : -22) * s, ly - 9 * s);
      c.stroke();
    }
  }
}

function drawProp(c, prop, G) {
  const { x, y, s, kind } = prop;
  if (kind === 'house') drawHouse(c, prop, G);
  else if (kind === 'tree') drawTree(c, prop, false);
  else if (kind === 'pine') drawTree(c, prop, true);
  else if (kind === 'bamboo') drawBamboo(c, prop, G);
  else if (kind === 'rock') {
    shadow(c, x, y + 8, 30 * s);
    c.fillStyle = '#8d8577';
    c.beginPath();
    c.moveTo(x - 30 * s, y + 10 * s);
    c.lineTo(x - 16 * s, y - 26 * s);
    c.lineTo(x + 8 * s, y - 38 * s);
    c.lineTo(x + 30 * s, y - 8 * s);
    c.lineTo(x + 24 * s, y + 10 * s);
    c.closePath();
    c.fill();
    c.fillStyle = '#a79c8a';
    c.beginPath();
    c.moveTo(x - 16 * s, y - 26 * s);
    c.lineTo(x + 8 * s, y - 38 * s);
    c.lineTo(x + 12 * s, y - 6 * s);
    c.lineTo(x - 6 * s, y - 4 * s);
    c.closePath();
    c.fill();
  } else if (kind === 'saltspire') {
    shadow(c, x, y + 6, 24 * s);
    for (let i = 0; i < 3; i += 1) {
      const off = (i - 1) * 15 * s, h = (44 - Math.abs(i - 1) * 13) * s;
      c.fillStyle = i === 1 ? '#fdf6e3' : '#eadfc6';
      c.beginPath();
      c.moveTo(x + off - 11 * s, y + 8 * s);
      c.lineTo(x + off, y - h);
      c.lineTo(x + off + 11 * s, y + 8 * s);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#ff8a4a';
    c.beginPath();
    c.arc(x, y - 30 * s, 4 * s, 0, Math.PI * 2);
    c.fill();
  } else if (kind === 'crate' || kind === 'barrel') {
    shadow(c, x, y + 10, 18 * s);
    if (kind === 'crate') {
      c.fillStyle = '#a87c50';
      c.fillRect(x - 16 * s, y - 20 * s, 32 * s, 32 * s);
      c.strokeStyle = '#7a5636';
      c.lineWidth = 3;
      c.strokeRect(x - 16 * s, y - 20 * s, 32 * s, 32 * s);
      c.beginPath();
      c.moveTo(x - 16 * s, y - 20 * s); c.lineTo(x + 16 * s, y + 12 * s);
      c.moveTo(x + 16 * s, y - 20 * s); c.lineTo(x - 16 * s, y + 12 * s);
      c.stroke();
    } else {
      c.fillStyle = '#8a623f';
      c.beginPath();
      c.ellipse(x, y - 4 * s, 15 * s, 19 * s, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#5f4128';
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, y - 13 * s, 15 * s, 5 * s, 0, 0, Math.PI); c.stroke();
      c.beginPath(); c.ellipse(x, y + 5 * s, 15 * s, 5 * s, 0, 0, Math.PI); c.stroke();
    }
  } else if (kind === 'stall') {
    shadow(c, x, y + 14, 40);
    c.fillStyle = '#8a623f';
    c.fillRect(x - 34, y - 6, 68, 26);
    for (let i = 0; i < 5; i += 1) {
      c.fillStyle = i % 2 ? '#f7ecd2' : prop.roof;
      c.beginPath();
      c.moveTo(x - 42 + i * 17, y - 8);
      c.lineTo(x - 34 + i * 17, y - 40);
      c.lineTo(x - 17 + i * 17, y - 40);
      c.lineTo(x - 25 + i * 17, y - 8);
      c.closePath();
      c.fill();
    }
    c.fillStyle = '#ffd166';
    for (let i = 0; i < 4; i += 1) { c.beginPath(); c.arc(x - 24 + i * 16, y + 4, 6, 0, Math.PI * 2); c.fill(); }
    glow(c, x, y - 16, 56, 'rgba(255,190,90,0.5)', 0.35 + G.darkness * 0.4);
  } else if (kind === 'well') {
    shadow(c, x, y + 12, 34 * s);
    c.fillStyle = '#9a9184';
    c.beginPath(); c.ellipse(x, y, 30 * s, 20 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2a4a5e';
    c.beginPath(); c.ellipse(x, y - 2 * s, 21 * s, 13 * s, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#6e4c2e';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(x - 28 * s, y); c.lineTo(x - 28 * s, y - 44 * s);
    c.moveTo(x + 28 * s, y); c.lineTo(x + 28 * s, y - 44 * s);
    c.stroke();
    c.fillStyle = '#b5523c';
    c.beginPath();
    c.moveTo(x - 38 * s, y - 40 * s);
    c.lineTo(x, y - 62 * s);
    c.lineTo(x + 38 * s, y - 40 * s);
    c.closePath();
    c.fill();
  } else if (kind === 'boat') {
    c.save();
    c.translate(x, y);
    c.rotate(prop.angle || 0);
    c.scale(s, s);
    c.fillStyle = '#7a4a30';
    c.beginPath();
    c.moveTo(-52, -14); c.lineTo(52, -14); c.lineTo(34, 16); c.lineTo(-34, 16);
    c.closePath();
    c.fill();
    c.fillStyle = '#a87c50';
    c.fillRect(-44, -18, 88, 8);
    c.strokeStyle = '#6e4c2e';
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -64); c.stroke();
    c.fillStyle = '#f7ecd2';
    c.beginPath();
    c.moveTo(2, -62); c.lineTo(34, -20); c.lineTo(2, -20);
    c.closePath();
    c.fill();
    c.restore();
  } else if (kind === 'post') {
    c.strokeStyle = '#5f4128';
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 52); c.stroke();
    const flicker = 0.85 + Math.sin(G.playTime * 7 + prop.seed) * 0.15;
    glow(c, x, y - 60, 58, 'rgba(255,190,90,0.6)', (0.25 + G.darkness * 0.55) * flicker);
    c.fillStyle = '#ffd9a0';
    c.beginPath(); c.ellipse(x, y - 60, 11, 14, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#b5523c';
    c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y - 60, 11, 14, 0, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#b5523c';
    c.fillRect(x - 8, y - 78, 16, 5);
  } else if (kind === 'gate') {
    shadow(c, x, y + 6, 66);
    c.fillStyle = '#b03a3a';
    c.fillRect(x - 62, y - 104, 13, 108);
    c.fillRect(x + 49, y - 104, 13, 108);
    c.fillRect(x - 84, y - 122, 168, 15);
    c.fillRect(x - 70, y - 92, 140, 10);
    for (let i = -1; i <= 1; i += 1) {
      const lx = x + i * 42;
      glow(c, lx, y - 70, 44, 'rgba(255,190,90,0.6)', 0.3 + G.darkness * 0.5);
      c.fillStyle = '#ffe3ae';
      c.beginPath(); c.ellipse(lx, y - 70, 10, 13, 0, 0, Math.PI * 2); c.fill();
    }
  }
}

/* ---------------- characters ---------------- */

function drawKeeper(c, G) {
  const p = G.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 4 : Math.sin(G.playTime * 2.2) * 1.2;
  shadow(c, p.x, p.y + 4, 22);
  if (p.shield > 0) {
    c.strokeStyle = 'rgba(247,236,210,0.75)';
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(p.x, p.y - 30, 34, 42, 0, 0, Math.PI * 2);
    c.stroke();
  }
  const flash = p.invuln > 0 && Math.floor(G.playTime * 14) % 2 === 0;
  c.save();
  c.translate(p.x, p.y - bob);
  c.scale(p.facing, 1);
  // Cloak and body.
  c.fillStyle = flash ? '#ffffff' : '#1f6f6b';
  c.beginPath();
  c.moveTo(-15, 0);
  c.quadraticCurveTo(-19, -38, -9, -52);
  c.lineTo(11, -52);
  c.quadraticCurveTo(19, -36, 15, 0);
  c.closePath();
  c.fill();
  c.fillStyle = flash ? '#ffffff' : '#2a8a84';
  c.beginPath();
  c.moveTo(-9, -52); c.lineTo(11, -52); c.lineTo(13, -6); c.lineTo(-6, -6);
  c.closePath();
  c.fill();
  c.fillStyle = '#c9a86a';
  c.fillRect(-12, -26, 26, 6);
  // Head and wide hat.
  c.fillStyle = flash ? '#ffffff' : '#f2c79b';
  c.beginPath(); c.arc(1, -60, 12, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#e8b04b';
  c.beginPath(); c.ellipse(1, -68, 24, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#d99a35';
  c.beginPath(); c.ellipse(1, -72, 12, 7, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = '#1d2333';
  c.beginPath(); c.arc(7, -60, 2.2, 0, Math.PI * 2); c.fill();
  // Lantern staff, swung on attack.
  const swing = p.swingT > 0 ? Math.sin((0.24 - p.swingT) / 0.24 * Math.PI) * 1.5 : 0;
  c.save();
  c.translate(13, -40);
  c.rotate(0.5 - swing);
  c.strokeStyle = '#6e4c2e';
  c.lineWidth = 5;
  c.beginPath(); c.moveTo(0, 16); c.lineTo(0, -46); c.stroke();
  const flicker = 0.9 + Math.sin(G.playTime * 9) * 0.1;
  glow(c, 0, -56, 62, 'rgba(255,200,100,0.65)', (0.4 + G.darkness * 0.5) * flicker);
  c.fillStyle = '#ffe3ae';
  c.beginPath(); c.ellipse(0, -56, 12, 15, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#b5523c';
  c.lineWidth = 2;
  c.beginPath(); c.ellipse(0, -56, 12, 15, 0, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.moveTo(-12, -56); c.lineTo(12, -56); c.stroke();
  c.fillStyle = '#b5523c';
  c.fillRect(-8, -75, 16, 5);
  c.restore();
  c.restore();
  if (p.swingT > 0) {
    c.save();
    c.globalAlpha = p.swingT / 0.24 * 0.55;
    c.strokeStyle = '#ffe3ae';
    c.lineWidth = 13;
    c.beginPath();
    c.arc(p.x, p.y - 34, 66, p.swingAngle - 0.95, p.swingAngle + 0.95);
    c.stroke();
    c.restore();
  }
  if (G.catCarried) drawCat(c, p.x - p.facing * 20, p.y - 46, G);
}

function drawCat(c, x, y, G) {
  const bob = Math.sin(G.playTime * 5) * 1.5;
  shadow(c, x, y + 12, 15);
  c.fillStyle = '#e8913a';
  c.beginPath(); c.ellipse(x, y + bob, 17, 11, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + 15, y - 6 + bob, 9, 0, Math.PI * 2); c.fill();
  c.beginPath();
  c.moveTo(x + 9, y - 13 + bob); c.lineTo(x + 11, y - 21 + bob); c.lineTo(x + 15, y - 14 + bob);
  c.moveTo(x + 17, y - 14 + bob); c.lineTo(x + 21, y - 21 + bob); c.lineTo(x + 23, y - 12 + bob);
  c.fill();
  c.strokeStyle = '#e8913a';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(x - 16, y + bob);
  c.quadraticCurveTo(x - 28, y - 8 + bob, x - 24, y - 20 + Math.sin(G.playTime * 6) * 4);
  c.stroke();
  c.fillStyle = '#1d2333';
  c.beginPath(); c.arc(x + 18, y - 7 + bob, 1.8, 0, Math.PI * 2); c.fill();
}

function drawNpc(c, npc, G) {
  const bob = npc.moving ? Math.abs(Math.sin(npc.walkPhase)) * 3.4 : Math.sin(G.playTime * 2 + npc.x) * 1;
  shadow(c, npc.x, npc.y + 4, 19);
  c.save();
  c.translate(npc.x, npc.y - bob);
  c.scale(npc.facing, 1);
  c.fillStyle = npc.def.color;
  c.beginPath();
  c.moveTo(-13, 0);
  c.quadraticCurveTo(-16, -34, -8, -47);
  c.lineTo(10, -47);
  c.quadraticCurveTo(16, -32, 13, 0);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(-3, -47, 7, 44);
  c.fillStyle = '#f2c79b';
  c.beginPath(); c.arc(1, -55, 11, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2c22';
  c.beginPath(); c.arc(1, -60, 11, Math.PI, Math.PI * 2); c.fill();
  if (npc.def.id === 'lumi') {
    c.fillStyle = '#ffd166';
    c.beginPath(); c.arc(1, -70, 6, 0, Math.PI * 2); c.fill();
    glow(c, 1, -70, 26, 'rgba(255,209,102,0.7)', 0.6);
  }
  if (npc.def.id === 'fen') {
    c.strokeStyle = '#6e4c2e';
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(15, 0); c.lineTo(18, -44); c.stroke();
    c.fillStyle = '#e8e2d2';
    c.beginPath(); c.ellipse(2, -42, 7, 12, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#1d2333';
  c.beginPath(); c.arc(6, -55, 2, 0, Math.PI * 2); c.fill();
  c.restore();
  // Name plate and quest mark.
  const state = G.quests[npc.def.quest];
  const ready = (npc.def.id === 'lumi' && G.quests.letter === 1)
    || (state === 1 && ((npc.def.quest === 'cat' && G.catCarried)
      || (npc.def.quest === 'saltfetch' && G.inv.salt >= 3)
      || (npc.def.quest === 'paperfetch' && G.inv.paper >= 4)));
  text(c, npc.def.name, npc.x, npc.y - 88, 15, '#ffffff', 'center', SANS, 'bold');
  if (state === 0 || ready) {
    const mark = ready ? '?' : '!';
    const bounce = Math.sin(G.playTime * 4) * 3;
    c.fillStyle = ready ? '#7bc96f' : '#ffd166';
    c.beginPath(); c.arc(npc.x, npc.y - 112 + bounce, 13, 0, Math.PI * 2); c.fill();
    text(c, mark, npc.x, npc.y - 111 + bounce, 19, '#3a2a10', 'center', SANS, 'bold');
  }
}

function drawEnemy(c, enemy, G) {
  const { x, y } = enemy;
  const flash = enemy.flash > 0;
  shadow(c, x, y + 6, enemy.radius + 6);
  if (enemy.state === 'crouch' || enemy.state === 'slam') {
    c.strokeStyle = 'rgba(255,90,70,0.85)';
    c.lineWidth = 4;
    c.setLineDash([8, 7]);
    c.beginPath();
    c.arc(x, y, enemy.type === 'statue' ? 118 : 54, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  c.save();
  c.translate(x, y);
  c.scale(enemy.facing || 1, 1);
  if (enemy.type === 'wolf') {
    const run = Math.sin(enemy.walkPhase) * 6;
    const crouch = enemy.state === 'crouch' ? 7 : 0;
    c.fillStyle = flash ? '#ffffff' : '#5b6b8c';
    c.beginPath(); c.ellipse(0, -24 + crouch, 34, 19, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = flash ? '#ffffff' : '#6d7fa3';
    c.beginPath(); c.arc(30, -36 + crouch, 16, 0, Math.PI * 2); c.fill();
    c.beginPath();
    c.moveTo(20, -48 + crouch); c.lineTo(24, -64 + crouch); c.lineTo(31, -50 + crouch);
    c.moveTo(34, -50 + crouch); c.lineTo(41, -63 + crouch); c.lineTo(44, -47 + crouch);
    c.fill();
    c.fillStyle = flash ? '#ffffff' : '#48587a';
    c.beginPath(); c.ellipse(46, -30 + crouch, 13, 8, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i += 1) {
      c.beginPath();
      c.moveTo(40 + i * 7, -24 + crouch); c.lineTo(43 + i * 7, -17 + crouch); c.lineTo(46 + i * 7, -24 + crouch);
      c.fill();
    }
    c.strokeStyle = flash ? '#ffffff' : '#48587a';
    c.lineWidth = 7;
    for (const [lx, phase] of [[-22, 0], [-8, 3.1], [14, 3.1], [26, 0]]) {
      c.beginPath();
      c.moveTo(lx, -12 + crouch);
      c.lineTo(lx + Math.sin(enemy.walkPhase + phase) * 8, 4);
      c.stroke();
    }
    void run;
    c.strokeStyle = flash ? '#ffffff' : '#5b6b8c';
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(-32, -30 + crouch);
    c.quadraticCurveTo(-52, -40 + crouch, -56, -22 + crouch + Math.sin(G.playTime * 6) * 4);
    c.stroke();
    glow(c, 36, -38 + crouch, 17, 'rgba(120,220,255,0.8)', 0.8);
    c.fillStyle = '#bdf0ff';
    c.beginPath(); c.arc(36, -38 + crouch, 3.4, 0, Math.PI * 2); c.fill();
  } else if (enemy.type === 'crow') {
    const flap = Math.sin(G.playTime * 13 + enemy.walkPhase) * 0.75;
    const hover = Math.sin(G.playTime * 3.4 + enemy.walkPhase) * 5;
    c.translate(0, -34 + hover);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.rotate(-flap * 0.8);
      c.fillStyle = flash ? '#ffffff' : '#3a3460';
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(34, -22, 58, -8);
      c.quadraticCurveTo(36, 6, 8, 10);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.fillStyle = flash ? '#ffffff' : '#2e2a4a';
    c.beginPath(); c.ellipse(0, 2, 19, 24, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(10, -20, 12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e8b04b';
    c.beginPath();
    c.moveTo(20, -22); c.lineTo(38, -17); c.lineTo(20, -12);
    c.closePath();
    c.fill();
    glow(c, 14, -22, 14, 'rgba(255,110,90,0.8)', 0.8);
    c.fillStyle = '#ffb3a0';
    c.beginPath(); c.arc(14, -22, 3, 0, Math.PI * 2); c.fill();
    c.fillStyle = flash ? '#ffffff' : '#241f3d';
    c.beginPath();
    c.moveTo(-14, 20); c.lineTo(-30, 44); c.lineTo(-6, 38); c.lineTo(2, 46); c.lineTo(8, 22);
    c.closePath();
    c.fill();
  } else {
    const stomp = Math.abs(Math.sin(enemy.walkPhase)) * 3;
    c.translate(0, -stomp);
    c.fillStyle = flash ? '#ffffff' : '#8d8577';
    c.beginPath();
    c.moveTo(-30, 4); c.lineTo(-34, -52); c.lineTo(-18, -84); c.lineTo(20, -84);
    c.lineTo(34, -50); c.lineTo(30, 4);
    c.closePath();
    c.fill();
    c.fillStyle = flash ? '#ffffff' : '#a79c8a';
    c.fillRect(-20, -112, 42, 34);
    c.fillStyle = '#6f9a52';
    c.beginPath(); c.ellipse(-8, -112, 18, 8, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(24, -58, 13, 18, 0.4, 0, Math.PI * 2); c.fill();
    const raise = enemy.state === 'slam' ? -34 : 0;
    c.fillStyle = flash ? '#ffffff' : '#7c7466';
    c.beginPath(); c.ellipse(-42, -46 + raise, 15, 26, 0.25, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(42, -46 + raise, 15, 26, -0.25, 0, Math.PI * 2); c.fill();
    glow(c, 1, -58, 34, 'rgba(255,140,60,0.75)', 0.75);
    c.fillStyle = '#ffb703';
    c.beginPath(); c.arc(1, -58, 9, 0, Math.PI * 2); c.fill();
    glow(c, -8, -96, 15, 'rgba(255,110,70,0.8)', 0.8);
    glow(c, 11, -96, 15, 'rgba(255,110,70,0.8)', 0.8);
    c.fillStyle = '#ffd9c9';
    c.beginPath(); c.arc(-8, -96, 3.4, 0, Math.PI * 2); c.arc(11, -96, 3.4, 0, Math.PI * 2); c.fill();
  }
  c.restore();
  if (enemy.hp < enemy.maxHp) {
    const w = enemy.radius * 2.1;
    c.fillStyle = 'rgba(20,24,38,0.75)';
    c.fillRect(x - w / 2, y - enemy.radius - 52, w, 7);
    c.fillStyle = '#e5534b';
    c.fillRect(x - w / 2 + 1, y - enemy.radius - 51, (w - 2) * clamp(enemy.hp / enemy.maxHp, 0, 1), 5);
  }
}

/* ---------------- lighthouses, nodes, pickups ---------------- */

function drawLighthouse(c, lantern, lit, G, index) {
  const { x, y } = lantern;
  shadow(c, x, y + 10, 52);
  if (lit) {
    glow(c, x, y - 70, 240, 'rgba(255,190,90,0.5)', 0.34 + G.darkness * 0.4);
    const pillar = c.createLinearGradient(0, y - 150, 0, y - 720);
    pillar.addColorStop(0, 'rgba(255,220,150,0.5)');
    pillar.addColorStop(1, 'rgba(255,220,150,0)');
    c.fillStyle = pillar;
    c.beginPath();
    c.moveTo(x - 20, y - 140);
    c.lineTo(x + 20, y - 140);
    c.lineTo(x + 58, y - 720);
    c.lineTo(x - 58, y - 720);
    c.closePath();
    c.fill();
  }
  c.fillStyle = '#9a9184';
  c.beginPath();
  c.moveTo(x - 44, y + 12); c.lineTo(x - 34, y - 26); c.lineTo(x + 34, y - 26); c.lineTo(x + 44, y + 12);
  c.closePath();
  c.fill();
  const flicker = 0.92 + Math.sin(G.playTime * 6 + index * 2) * 0.08;
  c.fillStyle = lit ? '#ffe9bd' : '#cfd4de';
  c.beginPath();
  c.moveTo(x - 30, y - 24);
  c.lineTo(x - 21, y - 128);
  c.lineTo(x + 21, y - 128);
  c.lineTo(x + 30, y - 24);
  c.closePath();
  c.fill();
  if (lit) glow(c, x, y - 78, 92, 'rgba(255,205,110,0.75)', 0.65 * flicker);
  c.strokeStyle = lit ? '#c98a3a' : '#8a93a5';
  c.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const yy = y - 44 - i * 24;
    const half = 28 - i * 2.2;
    c.beginPath(); c.moveTo(x - half, yy); c.lineTo(x + half, yy); c.stroke();
  }
  c.beginPath();
  c.moveTo(x, y - 24); c.lineTo(x, y - 128);
  c.moveTo(x - 30, y - 24); c.lineTo(x - 21, y - 128);
  c.moveTo(x + 30, y - 24); c.lineTo(x + 21, y - 128);
  c.stroke();
  c.fillStyle = lit ? '#ffd166' : '#aab3c2';
  c.beginPath(); c.arc(x, y - 80, lit ? 13 : 9, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#b5523c';
  c.beginPath();
  c.moveTo(x - 40, y - 126);
  c.lineTo(x, y - 164);
  c.lineTo(x + 40, y - 126);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffd166';
  c.beginPath(); c.arc(x, y - 168, 6, 0, Math.PI * 2); c.fill();
  if (!lit) {
    c.fillStyle = 'rgba(190,205,230,0.4)';
    for (let i = 0; i < 3; i += 1) {
      const drift = Math.sin(G.playTime * 0.7 + index + i * 2.1) * 22;
      c.beginPath();
      c.ellipse(x + drift, y - 40 - i * 30, 46 - i * 7, 13, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  text(c, lantern.name, x, y + 34, 16, '#ffffff', 'center', SANS, 'bold');
  if (G.lightingIndex === index && G.lightingProgress > 0) {
    c.strokeStyle = 'rgba(20,24,38,0.8)';
    c.lineWidth = 9;
    c.beginPath(); c.arc(x, y - 196, 24, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = '#ffd166';
    c.beginPath();
    c.arc(x, y - 196, 24, -Math.PI / 2, -Math.PI / 2 + G.lightingProgress * Math.PI * 2);
    c.stroke();
  }
}

function drawNode(c, node, G) {
  const bob = Math.sin(G.playTime * 3 + node.seed) * 2;
  const { x, y } = node;
  if (node.item === 'bamboo') {
    c.strokeStyle = '#5da75c';
    c.lineWidth = 6;
    for (let i = -1; i <= 1; i += 1) {
      c.beginPath(); c.moveTo(x + i * 11, y + 8); c.lineTo(x + i * 13, y - 44 + Math.abs(i) * 10); c.stroke();
    }
    c.strokeStyle = '#79bd6e';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(x, y - 40); c.lineTo(x + 20, y - 52); c.moveTo(x, y - 32); c.lineTo(x - 20, y - 44); c.stroke();
  } else if (node.item === 'paper') {
    c.strokeStyle = '#7a9a5a';
    c.lineWidth = 4;
    for (let i = -2; i <= 2; i += 1) {
      c.beginPath(); c.moveTo(x + i * 9, y + 10); c.quadraticCurveTo(x + i * 11, y - 22, x + i * 13, y - 40); c.stroke();
    }
    c.fillStyle = '#f5ead2';
    c.beginPath(); c.ellipse(x, y - 44 + bob, 13, 9, 0.3, 0, Math.PI * 2); c.fill();
  } else if (node.item === 'salt') {
    for (let i = 0; i < 3; i += 1) {
      const off = (i - 1) * 13;
      c.fillStyle = i === 1 ? '#ffb703' : '#ff8a4a';
      c.beginPath();
      c.moveTo(x + off - 9, y + 8); c.lineTo(x + off, y - 34 + Math.abs(i - 1) * 12); c.lineTo(x + off + 9, y + 8);
      c.closePath();
      c.fill();
    }
    glow(c, x, y - 16, 38, 'rgba(255,150,70,0.6)', 0.4 + Math.sin(G.playTime * 4 + node.seed) * 0.15);
  } else {
    c.fillStyle = '#8a623f';
    c.beginPath(); c.ellipse(x, y - 8 + bob * 0.4, 14, 17, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffb703';
    c.beginPath(); c.ellipse(x, y - 20 + bob * 0.4, 9, 6, 0, 0, Math.PI * 2); c.fill();
    glow(c, x, y - 16, 34, 'rgba(255,183,3,0.55)', 0.4);
  }
}

export function drawItemIcon(c, item, x, y, size) {
  const s = size / 24;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (item === 'oil') {
    c.fillStyle = '#8a623f';
    c.beginPath(); c.ellipse(0, 2, 10, 12, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffb703';
    c.beginPath(); c.ellipse(0, -7, 6.5, 4.5, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(0, -13, 3.4, 0, Math.PI * 2); c.fill();
  } else if (item === 'paper') {
    c.fillStyle = '#f5ead2';
    c.fillRect(-9, -12, 18, 24);
    c.strokeStyle = '#c9b586';
    c.lineWidth = 2;
    c.strokeRect(-9, -12, 18, 24);
    c.beginPath(); c.moveTo(-5, -5); c.lineTo(5, -5); c.moveTo(-5, 1); c.lineTo(5, 1); c.moveTo(-5, 7); c.lineTo(3, 7); c.stroke();
  } else if (item === 'bamboo') {
    c.strokeStyle = '#5da75c';
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(-4, 13); c.lineTo(-2, -13); c.moveTo(6, 13); c.lineTo(8, -9); c.stroke();
    c.strokeStyle = '#79bd6e';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(-2, -11); c.lineTo(10, -16); c.moveTo(7, -7); c.lineTo(-6, -13); c.stroke();
  } else if (item === 'salt') {
    c.fillStyle = '#ff8a4a';
    c.beginPath();
    c.moveTo(-10, 12); c.lineTo(-3, -8); c.lineTo(2, 12);
    c.moveTo(-1, 12); c.lineTo(6, -14); c.lineTo(12, 12);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffb703';
    c.beginPath(); c.arc(6, -6, 3, 0, Math.PI * 2); c.fill();
  } else if (item === 'heart') {
    c.fillStyle = '#e5534b';
    c.beginPath();
    c.moveTo(0, 11);
    c.bezierCurveTo(-15, 0, -11, -13, -4, -13);
    c.bezierCurveTo(-1, -13, 0, -10, 0, -8);
    c.bezierCurveTo(0, -10, 1, -13, 4, -13);
    c.bezierCurveTo(11, -13, 15, 0, 0, 11);
    c.fill();
  } else if (item === 'flare') {
    c.fillStyle = '#b5523c';
    c.fillRect(-4, -4, 8, 16);
    c.fillStyle = '#ffd166';
    c.beginPath(); c.arc(0, -11, 6, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

/* ---------------- world frame ---------------- */

export function drawWorld(G, c) {
  const cam = G.cam;
  const shakeX = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 26 : 0;
  const shakeY = G.shake > 0 ? (Math.random() - 0.5) * G.shake * 26 : 0;
  const ox = Math.round(cam.x - VIEW.width / 2 + shakeX);
  const oy = Math.round(cam.y - VIEW.height / 2 + shakeY);
  c.fillStyle = '#1f5f7d';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const scale = G.world.terrainScale;
  c.drawImage(
    G.world.terrain,
    Math.max(0, ox) * scale, Math.max(0, oy) * scale,
    Math.min(VIEW.width, WORLD.width - Math.max(0, ox)) * scale,
    Math.min(VIEW.height, WORLD.height - Math.max(0, oy)) * scale,
    Math.max(0, -ox), Math.max(0, -oy),
    Math.min(VIEW.width, WORLD.width - Math.max(0, ox)),
    Math.min(VIEW.height, WORLD.height - Math.max(0, oy)),
  );
  c.save();
  c.translate(-ox, -oy);
  const inView = (x, y, m) => x > ox - (m || 140) && x < ox + VIEW.width + (m || 140)
    && y > oy - (m || 180) && y < oy + VIEW.height + (m || 140);

  // Quest marker beam in the world.
  const target = questTarget(G);
  if (G.screen === 'play') {
    const pulse = 0.6 + Math.sin(G.playTime * 4) * 0.25;
    const beam = c.createLinearGradient(0, target.y - 60, 0, target.y - 340);
    beam.addColorStop(0, `rgba(255,209,102,${0.4 * pulse})`);
    beam.addColorStop(1, 'rgba(255,209,102,0)');
    c.fillStyle = beam;
    c.fillRect(target.x - 9, target.y - 340, 18, 280);
    c.fillStyle = '#ffd166';
    c.save();
    c.translate(target.x, target.y - 86 + Math.sin(G.playTime * 4) * 6);
    c.rotate(Math.PI / 4);
    c.fillRect(-11, -11, 22, 22);
    c.restore();
  }

  for (const node of G.world.nodes) {
    if (node.ready && inView(node.x, node.y)) drawNode(c, node, G);
  }
  for (const pickup of G.pickups) {
    if (!inView(pickup.x, pickup.y)) continue;
    glow(c, pickup.x, pickup.y - 12, 30, 'rgba(255,220,150,0.6)', 0.5);
    drawItemIcon(c, pickup.item, pickup.x, pickup.y - 12 + Math.sin(pickup.bob) * 4, 30);
  }
  // Stranded boat on the south shore.
  if (inView(BOAT_POS.x, BOAT_POS.y, 200)) {
    c.save();
    c.translate(BOAT_POS.x, BOAT_POS.y);
    c.rotate(G.boatFixed ? -0.15 : 0.5);
    c.fillStyle = '#7a4a30';
    c.beginPath();
    c.moveTo(-66, -18); c.lineTo(66, -18); c.lineTo(44, 22); c.lineTo(-44, 22);
    c.closePath();
    c.fill();
    c.fillStyle = '#a87c50';
    c.fillRect(-56, -23, 112, 10);
    c.strokeStyle = '#6e4c2e';
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, -18); c.lineTo(0, -84); c.stroke();
    c.fillStyle = G.boatFixed ? '#f7ecd2' : '#d8cbb0';
    c.beginPath();
    c.moveTo(3, -82); c.lineTo(46, -26); c.lineTo(3, -26);
    c.closePath();
    c.fill();
    if (!G.boatFixed) {
      c.strokeStyle = '#3a2c22';
      c.lineWidth = 3;
      c.beginPath(); c.moveTo(-30, 4); c.lineTo(-12, 16); c.lineTo(-26, 20); c.stroke();
    }
    c.restore();
    text(c, G.boatFixed ? 'Pippa boat, afloat again' : 'Stranded boat', BOAT_POS.x, BOAT_POS.y + 44, 16, '#ffffff', 'center', SANS, 'bold');
  }
  if (G.quests.cat === 1 && !G.catCarried && inView(CAT_HOME.x, CAT_HOME.y)) {
    drawCat(c, CAT_HOME.x, CAT_HOME.y, G);
    text(c, 'Miso', CAT_HOME.x, CAT_HOME.y - 42, 15, '#ffffff', 'center', SANS, 'bold');
  }

  // Depth sorted drawables: props, lighthouses, villagers, creatures, keeper.
  const drawables = [];
  for (const prop of G.world.props) if (inView(prop.x, prop.y, 190)) drawables.push({ y: prop.y, draw: () => drawProp(c, prop, G) });
  LANTERNS.forEach((lantern, i) => {
    if (inView(lantern.x, lantern.y, 320)) drawables.push({ y: lantern.y, draw: () => drawLighthouse(c, lantern, G.lit[i], G, i) });
  });
  for (const npc of G.npcs) if (inView(npc.x, npc.y)) drawables.push({ y: npc.y, draw: () => drawNpc(c, npc, G) });
  for (const enemy of G.enemies) if (inView(enemy.x, enemy.y, 200)) drawables.push({ y: enemy.y, draw: () => drawEnemy(c, enemy, G) });
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();
  // The keeper always reads clearly on top of the scenery.
  if (G.screen !== 'title') drawKeeper(c, G);

  for (const shot of G.projectiles) {
    glow(c, shot.x, shot.y, 26, 'rgba(90,80,160,0.7)', 0.7);
    c.fillStyle = '#241f3d';
    c.beginPath(); c.arc(shot.x, shot.y, 9, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6d64a8';
    c.beginPath(); c.arc(shot.x - 3, shot.y - 3, 3.5, 0, Math.PI * 2); c.fill();
  }
  for (const ring of G.rings) {
    c.save();
    c.globalAlpha = clamp(ring.life / 0.4, 0, 1) * 0.8;
    c.strokeStyle = ring.color;
    c.lineWidth = 7;
    c.beginPath(); c.ellipse(ring.x, ring.y, ring.r, ring.r * 0.62, 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
  for (const particle of G.particles) {
    c.save();
    c.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
    c.fillStyle = particle.color;
    c.beginPath(); c.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  for (const floater of G.floaters) {
    c.save();
    c.globalAlpha = clamp(floater.life, 0, 1);
    text(c, floater.text, floater.x, floater.y, 19, floater.color, 'center', SANS, 'bold');
    c.restore();
  }
  c.restore();

  // Sunset wash, then the night light pass with cut out lantern light.
  if (G.sunset > 0.02) {
    c.fillStyle = `rgba(255,128,66,${G.sunset * 0.22})`;
    c.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (G.darkness > 0.02) {
    const lc = lightCanvas.getContext('2d');
    lc.clearRect(0, 0, VIEW.width, VIEW.height);
    lc.fillStyle = `rgba(12,16,42,${G.darkness * 0.87})`;
    lc.fillRect(0, 0, VIEW.width, VIEW.height);
    lc.globalCompositeOperation = 'destination-out';
    const cut = (x, y, r, strength) => {
      const g = lc.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (G.screen !== 'title') {
      const lampR = (215 + G.player.lampLevel * 55) * (1 + (G.flareT > 0 ? G.flareT * 1.6 : 0));
      cut(G.player.x - ox, G.player.y - oy - 46, lampR, 0.96);
    }
    LANTERNS.forEach((lantern, i) => {
      if (G.lit[i] && inView(lantern.x, lantern.y, 420)) cut(lantern.x - ox, lantern.y - oy - 80, 330, 0.9);
    });
    for (const prop of G.world.props) {
      if (prop.kind === 'post' && inView(prop.x, prop.y)) cut(prop.x - ox, prop.y - oy - 60, 92, 0.62);
      if (prop.kind === 'house' && inView(prop.x, prop.y)) cut(prop.x - ox, prop.y - oy - 20, 104, 0.48);
    }
    for (const npc of G.npcs) if (inView(npc.x, npc.y)) cut(npc.x - ox, npc.y - oy - 40, 95, 0.7);
    lc.globalCompositeOperation = 'source-over';
    c.drawImage(lightCanvas, 0, 0);
    // Drifting fog banks at night.
    c.fillStyle = 'rgba(190,205,235,0.13)';
    for (let i = 0; i < 7; i += 1) {
      const fx = ((i * 263 + G.playTime * 16) % 1500) - 110;
      const fy = 90 + (i * 97) % 560 + Math.sin(G.playTime * 0.4 + i) * 16;
      c.beginPath();
      c.ellipse(fx, fy, 190, 34, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  // Weather.
  for (const drop of G.weather) {
    if (drop.kind === 'leaf') {
      c.save();
      c.translate(drop.x, drop.y);
      c.rotate(drop.phase);
      c.fillStyle = 'rgba(123,201,111,0.85)';
      c.beginPath(); c.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    } else if (drop.kind === 'saltrain') {
      c.strokeStyle = 'rgba(220,240,245,0.65)';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(drop.x, drop.y); c.lineTo(drop.x - 5, drop.y + 17); c.stroke();
    } else if (drop.kind === 'ash') {
      c.fillStyle = 'rgba(90,80,80,0.75)';
      c.beginPath(); c.arc(drop.x, drop.y, drop.size, 0, Math.PI * 2); c.fill();
    } else if (drop.kind === 'firefly') {
      glow(c, drop.x, drop.y, 15, 'rgba(255,230,140,0.8)', 0.5 + Math.sin(drop.phase * 2) * 0.35);
      c.fillStyle = '#fff3b0';
      c.beginPath(); c.arc(drop.x, drop.y, 2.4, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = 'rgba(255,244,200,0.55)';
      c.beginPath(); c.arc(drop.x, drop.y, drop.size * 0.7, 0, Math.PI * 2); c.fill();
    }
  }
  // Vignette.
  const vignette = c.createRadialGradient(640, 360, 420, 640, 360, 820);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, `rgba(10,12,28,${0.24 + G.darkness * 0.3})`);
  c.fillStyle = vignette;
  c.fillRect(0, 0, VIEW.width, VIEW.height);
}

/* ---------------- maps ---------------- */

export const MAP_GRID = { cols: 72, rows: 52 };
export function mapCellColor(x, y) {
  if (!isLand(x, y)) return '#2a7f9e';
  return regionAt(x, y).ground;
}

function drawMapInto(G, c, x, y, w, h, detailed) {
  const sx = w / WORLD.width, sy = h / WORLD.height;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 10);
  c.clip();
  c.fillStyle = '#1c2438';
  c.fillRect(x, y, w, h);
  const cellW = WORLD.width / MAP_GRID.cols, cellH = WORLD.height / MAP_GRID.rows;
  for (let row = 0; row < MAP_GRID.rows; row += 1) {
    for (let col = 0; col < MAP_GRID.cols; col += 1) {
      const explored = G.explored[row * MAP_GRID.cols + col];
      const wx = (col + 0.5) * cellW, wy = (row + 0.5) * cellH;
      c.fillStyle = explored ? mapCellColor(wx, wy) : '#232b42';
      c.fillRect(x + col * cellW * sx - 0.5, y + row * cellH * sy - 0.5, cellW * sx + 1, cellH * sy + 1);
    }
  }
  // Roads the keeper has walked near.
  c.strokeStyle = 'rgba(247,236,210,0.85)';
  c.lineWidth = detailed ? 3.4 : 2;
  c.lineCap = 'round';
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i += 1) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 60);
      for (let step = 0; step < steps; step += 1) {
        const mx = ax + (bx - ax) * (step + 0.5) / steps;
        const my = ay + (by - ay) * (step + 0.5) / steps;
        const cell = G.explored[Math.floor(my / cellH) * MAP_GRID.cols + Math.floor(mx / cellW)];
        if (!cell) continue;
        c.beginPath();
        c.moveTo(x + (ax + (bx - ax) * step / steps) * sx, y + (ay + (by - ay) * step / steps) * sy);
        c.lineTo(x + (ax + (bx - ax) * (step + 1) / steps) * sx, y + (ay + (by - ay) * (step + 1) / steps) * sy);
        c.stroke();
      }
    }
  }
  // Region labels on the big map.
  if (detailed) {
    const labelAt = {
      harbor: [520, 1640], bamboo: [1080, 370], salt: [2680, 2210],
      volcano: [2620, 330], city: [1380, 790],
    };
    for (const region of REGIONS) {
      const [lx, ly] = labelAt[region.id];
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.75)';
      c.shadowBlur = 6;
      text(c, region.name, x + lx * sx, y + ly * sy, 23, '#ffffff', 'center', FONT, 'bold');
      c.restore();
    }
  }
  // Lighthouses.
  LANTERNS.forEach((lantern, i) => {
    const px = x + lantern.x * sx, py = y + lantern.y * sy;
    const cell = G.explored[Math.floor(lantern.y / cellH) * MAP_GRID.cols + Math.floor(lantern.x / cellW)];
    if (!G.lit[i] && !cell && !detailed) return;
    if (G.lit[i]) glow(c, px, py, detailed ? 30 : 15, 'rgba(255,209,102,0.85)', 0.85);
    c.fillStyle = G.lit[i] ? '#ffd166' : 'rgba(220,228,242,0.9)';
    c.strokeStyle = '#3a2a10';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(px, py, detailed ? 10 : 5.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (detailed) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.8)';
      c.shadowBlur = 4;
      text(c, lantern.name, px, py - 20, 14.5, '#ffffff', 'center', SANS, 'bold');
      c.restore();
    }
  });
  // Quest marker and keeper.
  const target = questTarget(G);
  const qx = x + target.x * sx, qy = y + target.y * sy;
  c.fillStyle = '#ff7a66';
  c.save();
  c.translate(qx, qy);
  c.rotate(Math.PI / 4);
  const qs = detailed ? 9 : 6;
  c.fillRect(-qs, -qs, qs * 2, qs * 2);
  c.restore();
  const px = x + G.player.x * sx, py = y + G.player.y * sy;
  c.save();
  c.translate(px, py);
  c.rotate(Math.atan2(G.player.faceY, G.player.faceX));
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#1d2333';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(detailed ? 13 : 9, 0);
  c.lineTo(detailed ? -9 : -6, detailed ? 8 : 5.5);
  c.lineTo(detailed ? -9 : -6, detailed ? -8 : -5.5);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  c.restore();
  c.strokeStyle = PALETTE.panelEdge;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(x, y, w, h, 10);
  c.stroke();
}

export function fullMapRect() {
  return { x: 150, y: 92, w: 980, h: 540 };
}

export function drawFullMap(G, c) {
  c.fillStyle = 'rgba(10,13,26,0.72)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(c, 120, 34, 1040, 652);
  text(c, 'Lanternwild', 640, 64, 32, PALETTE.gold, 'center', FONT, 'bold');
  const rect = fullMapRect();
  drawMapInto(G, c, rect.x, rect.y, rect.w, rect.h, true);
  text(c, 'Click a lit lighthouse to fast travel.  M or Esc closes the map.', 640, 660, 18, PALETTE.text, 'center', SANS, 'bold');
  text(c, `Lighthouses lit: ${G.litCount} of 12`, 176, 660, 17, PALETTE.muted, 'left');
}

/* ---------------- HUD and panels ---------------- */

function bar(c, x, y, w, h, fraction, color, label) {
  c.fillStyle = 'rgba(20,24,38,0.82)';
  c.beginPath(); c.roundRect(x, y, w, h, 7); c.fill();
  c.fillStyle = color;
  const fillW = Math.max(0, (w - 4) * clamp(fraction, 0, 1));
  if (fillW > 2) {
    c.beginPath(); c.roundRect(x + 2, y + 2, fillW, h - 4, 5); c.fill();
  }
  c.strokeStyle = 'rgba(247,236,210,0.65)';
  c.lineWidth = 1.4;
  c.beginPath(); c.roundRect(x, y, w, h, 7); c.stroke();
  if (label) text(c, label, x + w / 2, y + h / 2 + 1, 14.5, '#ffffff', 'center', SANS, 'bold');
}

export function drawHud(G, c) {
  const p = G.player;
  // Health, oil and shield, top left.
  panel(c, 16, 14, 300, 104, 0.78);
  text(c, 'Lantern Keeper', 32, 36, 17, PALETTE.gold, 'left', FONT, 'bold');
  bar(c, 32, 50, 268, 20, p.hp / p.maxHp, PALETTE.health, `Health ${Math.ceil(p.hp)} / ${p.maxHp}`);
  bar(c, 32, 76, 170, 20, clamp(G.inv.oil / 14, 0, 1), PALETTE.oil, `Oil ${G.inv.oil}`);
  drawItemIcon(c, 'flare', 224, 86, 26);
  text(c, `x ${p.flares}`, 240, 87, 16, PALETTE.text, 'left', SANS, 'bold');
  if (p.shield > 0) {
    text(c, `Shield ${Math.ceil(p.shield)}`, 32, 108, 14, '#bfe3e6', 'left', SANS, 'bold');
  }
  // Lighthouse progress, top center left of minimap.
  panel(c, 332, 14, 330, 62, 0.78);
  text(c, `Paper lighthouses  ${G.litCount} / 12`, 497, 34, 18, PALETTE.gold, 'center', SANS, 'bold');
  for (let i = 0; i < 12; i += 1) {
    const lx = 372 + i * 23;
    if (G.lit[i]) glow(c, lx, 58, 15, 'rgba(255,209,102,0.8)', 0.8);
    c.fillStyle = G.lit[i] ? '#ffd166' : 'rgba(200,210,228,0.45)';
    c.beginPath(); c.ellipse(lx, 58, 6.5, 8.5, 0, 0, Math.PI * 2); c.fill();
  }
  // Clock.
  const clockX = 706, clockY = 45;
  panel(c, 678, 14, 252, 62, 0.78);
  c.fillStyle = G.darkness > 0.5 ? '#2a3460' : '#bfe3f2';
  c.beginPath(); c.arc(clockX, clockY, 21, 0, Math.PI * 2); c.fill();
  const sunAngle = (G.timeOfDay - 0.25) * Math.PI * 2;
  c.fillStyle = G.darkness > 0.5 ? '#f5ead2' : '#ffb703';
  c.beginPath();
  c.arc(clockX + Math.cos(sunAngle) * 12, clockY + Math.sin(sunAngle) * 12, 7, 0, Math.PI * 2);
  c.fill();
  const phase = G.darkness > 0.62 ? 'Night fog' : G.sunset > 0.4 ? 'Sunset' : G.darkness > 0.25 ? 'Dusk' : 'Daylight';
  text(c, `${regionAt(p.x, p.y).name}`, 742, 34, 17.5, PALETTE.text, 'left', SANS, 'bold');
  text(c, phase, 742, 58, 15, PALETTE.muted, 'left');
  // Minimap, top right.
  drawMapInto(G, c, 1024, 14, 240, 174, false);
  text(c, 'M map', 1264, 202, 14, PALETTE.muted, 'right', SANS, 'bold');
  // Quest tracker under the minimap.
  const target = questTarget(G);
  panel(c, 880, 216, 384, 74, 0.8);
  text(c, 'QUEST', 898, 236, 13.5, PALETTE.gold, 'left', SANS, 'bold');
  wrap(c, target.label, 898, 258, 348, 21, 17, PALETTE.text);
  const metres = Math.round(dist(p.x, p.y, target.x, target.y) / 10);
  text(c, `${metres} m`, 1246, 236, 15, PALETTE.muted, 'right', SANS, 'bold');
  // Controls hint, bottom left.
  panel(c, 16, 664, 560, 42, 0.68);
  text(c, 'WASD move   Shift sprint   E interact   J / Click attack   K flare   I bag   H help', 32, 686, 15, PALETTE.text, 'left');
  if (isMuted()) text(c, 'Muted (N)', 1210, 686, 15, PALETTE.muted, 'right', SANS, 'bold');
  // Interact prompt.
  if (G.prompt) {
    c.font = `bold 18px ${SANS}`;
    const w = c.measureText(G.prompt).width + 44;
    panel(c, 640 - w / 2, 606, w, 44, 0.9);
    text(c, G.prompt, 640, 629, 18, PALETTE.gold, 'center', SANS, 'bold');
  }
  // Toasts.
  let toastY = 128;
  for (const toast of G.toasts) {
    c.save();
    c.globalAlpha = clamp(toast.life, 0, 1);
    c.font = `bold 17px ${SANS}`;
    const w = c.measureText(toast.text).width + 40;
    panel(c, 640 - w / 2, toastY, w, 40, 0.9);
    text(c, toast.text, 640, toastY + 21, 17, PALETTE.text, 'center', SANS, 'bold');
    c.restore();
    toastY += 48;
  }
  // Region banner.
  if (G.banner && G.banner.t > 0) {
    const alpha = clamp(Math.min(G.banner.t, 3.2 - G.banner.t), 0, 1);
    c.save();
    c.globalAlpha = alpha;
    text(c, G.banner.text, 640, 168, 44, '#ffffff', 'center', FONT, 'bold');
    if (G.banner.sub) text(c, G.banner.sub, 640, 204, 19, PALETTE.gold, 'center', SANS, 'bold');
    c.restore();
  }
}

export function drawInventory(G, c) {
  panel(c, 806, 96, 438, 560, 0.94);
  text(c, 'Keeper Bag and Crafting', 1025, 128, 25, PALETTE.gold, 'center', FONT, 'bold');
  const items = ['oil', 'paper', 'bamboo', 'salt'];
  items.forEach((item, i) => {
    const x = 852 + i * 104, y = 178;
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.beginPath(); c.roundRect(x - 44, y - 40, 88, 84, 10); c.fill();
    drawItemIcon(c, item, x, y - 12, 42);
    text(c, ITEMS[item].name, x, y + 20, 14.5, PALETTE.muted, 'center', SANS, 'bold');
    text(c, String(G.inv[item]), x, y + 36, 19, PALETTE.text, 'center', SANS, 'bold');
  });
  text(c, `Lamp level ${G.player.lampLevel} of 3    Flares ${G.player.flares}    Shield ${Math.ceil(G.player.shield)}`, 1025, 248, 16.5, PALETTE.text, 'center');
  let y = 286;
  RECIPES.forEach((recipe, i) => {
    const afford = canCraft(G, recipe);
    c.fillStyle = afford ? 'rgba(255,209,102,0.1)' : 'rgba(255,255,255,0.04)';
    c.beginPath(); c.roundRect(830, y - 30, 390, 76, 10); c.fill();
    text(c, `${i + 1}. ${recipe.name}`, 848, y - 12, 19, afford ? PALETTE.gold : PALETTE.muted, 'left', SANS, 'bold');
    const cost = Object.entries(recipe.cost).map(([item, amount]) => `${amount} ${ITEMS[item].name}`).join(' + ');
    text(c, cost, 848, y + 12, 15, PALETTE.text, 'left');
    text(c, recipe.text, 848, y + 32, 13.5, PALETTE.muted, 'left');
    button(G, c, `craft:${recipe.id}`, 1128, y - 18, 78, 40, 'Craft', afford);
    y += 86;
  });
  text(c, 'Keys 1 to 4 craft. I or Esc closes.', 1025, 636, 15.5, PALETTE.muted, 'center');
}

export function drawDialogue(G, c) {
  const dialogue = G.dialogue;
  if (!dialogue) return;
  const narrow = G.overlay === 'inventory';
  const panelX = narrow ? 36 : 190;
  const panelW = narrow ? 740 : 900;
  panel(c, panelX, 520, panelW, 168, 0.94);
  c.fillStyle = dialogue.color;
  c.beginPath(); c.arc(panelX + 68, 584, 34, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f2c79b';
  c.beginPath(); c.arc(panelX + 68, 574, 19, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2c22';
  c.beginPath(); c.arc(panelX + 68, 566, 19, Math.PI, Math.PI * 2); c.fill();
  text(c, dialogue.name, panelX + 126, 552, 23, PALETTE.gold, 'left', FONT, 'bold');
  wrap(c, dialogue.lines[dialogue.page], panelX + 126, 590, panelW - 170, 27, 20, PALETTE.text);
  const last = dialogue.page >= dialogue.lines.length - 1;
  const hint = last
    ? (dialogue.action && dialogue.action.startsWith('accept') ? 'Press E to accept the quest' : 'Press E to finish')
    : 'Press E to continue';
  text(c, hint, panelX + panelW - 32, 664, 16, PALETTE.muted, 'right', SANS, 'bold');
  G.uiButtons.push({ id: 'dialogue-next', x: panelX, y: 520, w: panelW, h: 168 });
}

export function drawHelp(G, c) {
  c.fillStyle = 'rgba(10,13,26,0.66)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(c, 250, 64, 780, 592, 0.96);
  text(c, 'How to play Lanternwild', 640, 104, 34, PALETTE.gold, 'center', FONT, 'bold');
  wrap(c, 'You are the last lantern keeper. Cross the island in any order, relight all 12 paper lighthouses, and keep the fog from swallowing the villages. Help the six villagers, gather oil, paper, bamboo and fire salt, and craft a brighter lamp, a paper shield and signal flares.', 310, 146, 660, 25, 18, PALETTE.text);
  const rows = [
    ['WASD / Arrows', 'Move across the island'],
    ['Shift', 'Sprint'],
    ['E (hold at a lighthouse)', 'Talk, harvest, light a lighthouse'],
    ['J or mouse click', 'Swing the lantern staff'],
    ['K', 'Signal flare: light burst that burns fog creatures'],
    ['M', 'Full map, click a lit lighthouse to fast travel'],
    ['I', 'Bag and crafting (keys 1 to 4 craft)'],
    ['H / P / Esc', 'Help, pause, close panels'],
    ['N', 'Mute or unmute sound'],
  ];
  let y = 252;
  for (const [key, meaning] of rows) {
    text(c, key, 330, y, 17.5, PALETTE.gold, 'left', SANS, 'bold');
    text(c, meaning, 620, y, 17.5, PALETTE.text, 'left');
    y += 34;
  }
  text(c, 'Night fog hides the island. Stay near your light, and light more lighthouses to push it back.', 640, 578, 16.5, PALETTE.muted, 'center');
  button(G, c, 'close-help', 545, 596, 190, 44, 'Back', true);
}

export function drawTitle(G, c) {
  const shade = c.createLinearGradient(0, 0, 0, VIEW.height);
  shade.addColorStop(0, 'rgba(16,20,40,0.42)');
  shade.addColorStop(0.55, 'rgba(16,20,40,0.18)');
  shade.addColorStop(1, 'rgba(16,20,40,0.62)');
  c.fillStyle = shade;
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)';
  c.shadowBlur = 16;
  text(c, 'LANTERNWILD', 640, 128, 92, '#ffe9bd', 'center', FONT, 'bold');
  c.restore();
  text(c, 'Relight the twelve paper lighthouses before the fog takes the island.', 640, 188, 24, '#ffffff', 'center', SANS, 'bold');
  text(c, 'One open island, five regions, six villagers, and a road that is yours to choose.', 640, 222, 19, PALETTE.paper, 'center');
  let y = 286;
  button(G, c, 'start', 490, y, 300, 58, G.hasSave ? 'New Journey' : 'Start Journey', true);
  y += 72;
  if (G.hasSave) {
    button(G, c, 'continue', 490, y, 300, 58, 'Continue Saved Journey', false);
    y += 72;
  }
  button(G, c, 'help', 490, y, 300, 54, 'How to Play', false);
  panel(c, 240, 618, 800, 66, 0.78);
  text(c, 'WASD move    Shift sprint    E interact    J / Click attack    K flare    M map    I bag', 640, 642, 18, PALETTE.text, 'center', SANS, 'bold');
  text(c, 'Harbor Village, Bamboo Forest, Salt Flats, Dormant Volcano, Lantern City', 640, 668, 16, PALETTE.gold, 'center');
}

export function drawPause(G, c) {
  c.fillStyle = 'rgba(10,13,26,0.6)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(c, 440, 190, 400, 340, 0.96);
  text(c, 'Paused', 640, 238, 38, PALETTE.gold, 'center', FONT, 'bold');
  button(G, c, 'resume', 520, 278, 240, 52, 'Resume', true);
  button(G, c, 'help', 520, 344, 240, 52, 'How to Play', false);
  button(G, c, 'mute', 520, 410, 240, 52, isMuted() ? 'Unmute Sound' : 'Mute Sound', false);
  button(G, c, 'restart', 520, 476, 240, 52, 'Restart Journey', false);
}

export function drawVictory(G, c) {
  c.fillStyle = 'rgba(12,16,36,0.55)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(c, 340, 84, 600, 560, 0.95);
  text(c, 'The Island Shines Again', 640, 158, 40, PALETTE.gold, 'center', FONT, 'bold');
  wrap(c, 'Twelve paper lighthouses burn from the harbor pier to the ash rim. The fog pulls back beyond the shore, and every village window answers with light.', 420, 208, 440, 27, 19, PALETTE.text);
  const minutes = Math.floor(G.stats.time / 60);
  const seconds = Math.floor(G.stats.time % 60);
  const rows = [
    ['Lighthouses lit', `${G.litCount} of 12`],
    ['Side quests done', `${G.stats.questsDone} of 6`],
    ['Fog creatures defeated', String(G.stats.kills)],
    ['Journey time', `${minutes} min ${seconds} sec`],
    ['Lamp level', `${G.player.lampLevel} of 3`],
  ];
  let y = 318;
  for (const [label, value] of rows) {
    text(c, label, 450, y, 20, PALETTE.muted, 'left');
    text(c, value, 830, y, 20, PALETTE.text, 'right', SANS, 'bold');
    y += 38;
  }
  button(G, c, 'keep-exploring', 450, 516, 380, 54, 'Keep Exploring', true);
  button(G, c, 'restart', 510, 580, 260, 44, 'New Journey', false);
}

export function drawDead(G, c) {
  c.fillStyle = 'rgba(10,13,30,0.72)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(c, 390, 220, 500, 280, 0.96);
  text(c, 'The Fog Took You', 640, 282, 40, '#ffb3a0', 'center', FONT, 'bold');
  wrap(c, 'You wake at the nearest lit lighthouse, your lantern still warm. The island keeps what you lit.', 460, 330, 360, 26, 18, PALETTE.text);
  button(G, c, 'respawn', 500, 412, 280, 56, 'Wake Up', true);
}
