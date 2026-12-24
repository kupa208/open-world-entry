// Living things and flying things: the three fog creatures with their own behaviour
// (fog wolves lunge, ink crows keep range and spit ink, stone statues slam), projectiles,
// particles, floating pickup drops and region weather. Difficulty scales with how many
// lighthouses burn, not with which region the keeper visits first.

import { ENEMY_TYPES, LANTERNS } from './config.js';
import { clamp, dist } from './random.js';
import { moveWithCollision, regionAt } from './world.js';
import { sfx } from './audio.js';

export function spawnEnemy(G, type, x, y) {
  const base = ENEMY_TYPES[type];
  const scale = 1 + G.litCount * 0.13;
  const enemy = {
    type, x, y, radius: base.radius, hp: Math.round(base.health * scale),
    maxHp: Math.round(base.health * scale), speed: base.speed * (0.92 + G.rng.next() * 0.16),
    damage: Math.round(base.damage * (1 + G.litCount * 0.06)),
    vx: 0, vy: 0, state: 'wander', stateT: G.rng.range(0.5, 2), attackCd: G.rng.range(0.6, 1.6),
    flash: 0, walkPhase: G.rng.range(0, 6), homeX: x, homeY: y, dead: false,
  };
  G.enemies.push(enemy);
  return enemy;
}

/** Keep fog creatures prowling near unlit lighthouses and dark corners, capped by progress. */
export function maintainSpawns(G, dt) {
  G.spawnTimer -= dt;
  const cap = 5 + G.litCount;
  if (G.spawnTimer > 0 || G.enemies.length >= cap) return;
  G.spawnTimer = 2.4;
  const unlit = LANTERNS.filter((_, i) => !G.lit[i]);
  const anchor = unlit.length && G.rng.chance(0.75)
    ? G.rng.pick(unlit)
    : { x: G.player.x + G.rng.range(-900, 900), y: G.player.y + G.rng.range(-700, 700) };
  const x = anchor.x + G.rng.range(-260, 260);
  const y = anchor.y + G.rng.range(-220, 220);
  const d = dist(x, y, G.player.x, G.player.y);
  if (d < 460 || d > 1250) return;
  const region = regionAt(x, y).id;
  let type = 'wolf';
  const roll = G.rng.next();
  if (region === 'volcano' || region === 'salt') type = roll < 0.34 ? 'statue' : roll < 0.62 ? 'crow' : 'wolf';
  else if (region === 'bamboo') type = roll < 0.55 ? 'wolf' : 'crow';
  else type = roll < 0.5 ? 'wolf' : roll < 0.85 ? 'crow' : 'statue';
  spawnEnemy(G, type, x, y);
}

export function burst(G, x, y, color, count, speed, life, size) {
  for (let i = 0; i < count; i += 1) {
    const a = G.rng.range(0, Math.PI * 2);
    const v = G.rng.range(speed * 0.25, speed);
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      life: G.rng.range(life * 0.5, life), maxLife: life,
      color, size: G.rng.range(size * 0.5, size), gravity: 130,
    });
  }
}

export function floater(G, x, y, text, color) {
  G.floaters.push({ x, y, text, color: color || '#ffd166', life: 1.5 });
}

export function dropPickup(G, x, y, item, amount) {
  G.pickups.push({ x: x + G.rng.range(-16, 16), y: y + G.rng.range(-12, 12), item, amount: amount || 1, bob: G.rng.range(0, 6), life: 45 });
}

/** Damage one creature; returns true when it dies and drops its spoils. */
export function damageEnemy(G, enemy, damage, angle) {
  enemy.hp -= damage;
  enemy.flash = 0.14;
  enemy.state = 'chase';
  const knock = enemy.type === 'statue' ? 60 : 260;
  enemy.vx += Math.cos(angle) * knock;
  enemy.vy += Math.sin(angle) * knock;
  burst(G, enemy.x, enemy.y - 14, enemy.type === 'crow' ? '#4a4470' : '#aebbd6', 7, 150, 0.45, 5);
  floater(G, enemy.x, enemy.y - 44, String(Math.round(damage)), '#ffffff');
  if (enemy.hp > 0) return false;
  enemy.dead = true;
  G.stats.kills += 1;
  burst(G, enemy.x, enemy.y - 12, '#ffd166', 22, 220, 0.8, 6);
  burst(G, enemy.x, enemy.y - 12, '#8fa3c8', 16, 160, 1, 8);
  const drops = { wolf: ['oil', 'paper'], crow: ['paper', 'oil'], statue: ['salt', 'salt', 'oil'] }[enemy.type];
  for (const item of drops) if (G.rng.chance(0.8)) dropPickup(G, enemy.x, enemy.y, item, 1);
  if (G.rng.chance(0.22)) dropPickup(G, enemy.x, enemy.y, 'heart', 1);
  sfx.hit();
  return true;
}

function updateEnemy(G, enemy, dt, hooks) {
  const p = G.player;
  const d = dist(enemy.x, enemy.y, p.x, p.y);
  const angle = Math.atan2(p.y - enemy.y, p.x - enemy.x);
  enemy.flash = Math.max(0, enemy.flash - dt);
  enemy.attackCd -= dt;
  enemy.stateT -= dt;
  let mx = 0, my = 0, speed = enemy.speed;

  if (enemy.state === 'wander') {
    if (enemy.stateT <= 0) {
      enemy.stateT = G.rng.range(1.4, 3.2);
      enemy.wanderAngle = G.rng.range(0, Math.PI * 2);
    }
    mx = Math.cos(enemy.wanderAngle || 0) * 0.35;
    my = Math.sin(enemy.wanderAngle || 0) * 0.35;
    const sight = G.darkness > 0.45 ? 470 : 390;
    if (d < sight) {
      enemy.state = 'chase';
      if (enemy.type === 'wolf') sfx.wolf();
      if (enemy.type === 'crow') sfx.crow();
    }
  } else if (enemy.type === 'wolf') {
    if (enemy.state === 'crouch') {
      speed = 0;
      if (enemy.stateT <= 0) {
        enemy.state = 'lunge';
        enemy.stateT = 0.34;
        enemy.vx = Math.cos(angle) * 560;
        enemy.vy = Math.sin(angle) * 560;
        enemy.lungeHit = false;
      }
    } else if (enemy.state === 'lunge') {
      speed = 0;
      if (!enemy.lungeHit && d < 52) {
        enemy.lungeHit = true;
        hooks.damagePlayer(enemy.damage, angle);
      }
      if (enemy.stateT <= 0) { enemy.state = 'chase'; enemy.attackCd = 1.5; }
    } else {
      mx = Math.cos(angle); my = Math.sin(angle);
      if (d < 205 && enemy.attackCd <= 0) { enemy.state = 'crouch'; enemy.stateT = 0.42; }
      if (d > 720) enemy.state = 'wander';
    }
  } else if (enemy.type === 'crow') {
    const want = d < 235 ? -1 : d > 330 ? 1 : 0;
    const strafe = Math.sin(G.playTime * 1.7 + enemy.walkPhase);
    mx = Math.cos(angle) * want + Math.cos(angle + Math.PI / 2) * strafe * 0.7;
    my = Math.sin(angle) * want + Math.sin(angle + Math.PI / 2) * strafe * 0.7;
    if (d < 430 && enemy.attackCd <= 0) {
      enemy.attackCd = 2.25;
      G.projectiles.push({
        x: enemy.x, y: enemy.y - 26, vx: Math.cos(angle) * 330, vy: Math.sin(angle) * 330,
        damage: enemy.damage, life: 1.8, hostile: true, radius: 9,
      });
      sfx.crow();
    }
    if (d > 760) enemy.state = 'wander';
  } else if (enemy.type === 'statue') {
    if (enemy.state === 'slam') {
      speed = 0;
      if (enemy.stateT <= 0) {
        enemy.state = 'chase';
        enemy.attackCd = 2.1;
        G.rings.push({ x: enemy.x, y: enemy.y, r: 18, maxR: 118, life: 0.4, color: '#ffb703' });
        burst(G, enemy.x, enemy.y, '#b8a888', 18, 240, 0.6, 6);
        G.shake = Math.max(G.shake, 0.22);
        if (d < 118) hooks.damagePlayer(enemy.damage, angle);
        sfx.hit();
      }
    } else {
      mx = Math.cos(angle); my = Math.sin(angle);
      if (d < 96 && enemy.attackCd <= 0) { enemy.state = 'slam'; enemy.stateT = 0.65; }
      if (d > 640) enemy.state = 'wander';
    }
  }

  const len = Math.hypot(mx, my) || 1;
  enemy.vx *= Math.pow(0.0018, dt);
  enemy.vy *= Math.pow(0.0018, dt);
  const vx = (mx / len) * speed * (mx || my ? 1 : 0) + enemy.vx;
  const vy = (my / len) * speed * (mx || my ? 1 : 0) + enemy.vy;
  if (enemy.type === 'crow') { enemy.x += vx * dt; enemy.y += vy * dt; }
  else moveWithCollision(G.world, enemy, vx * dt, vy * dt);
  enemy.walkPhase += dt * (Math.hypot(vx, vy) > 24 ? 9 : 2);
  enemy.facing = vx < -4 ? -1 : vx > 4 ? 1 : (enemy.facing || 1);
  // Contact damage for wolves and statues that walk into the keeper.
  if (enemy.type !== 'crow' && enemy.state === 'chase' && d < enemy.radius + 20 && enemy.attackCd <= 0) {
    enemy.attackCd = 1.1;
    hooks.damagePlayer(Math.round(enemy.damage * 0.8), angle);
  }
}

export function updateEnemies(G, dt, hooks) {
  for (const enemy of G.enemies) updateEnemy(G, enemy, dt, hooks);
  // Gentle separation so packs do not stack into one sprite.
  for (let i = 0; i < G.enemies.length; i += 1) {
    for (let j = i + 1; j < G.enemies.length; j += 1) {
      const a = G.enemies[i], b = G.enemies[j];
      const d = dist(a.x, a.y, b.x, b.y);
      if (d > 0 && d < 46) {
        const push = ((46 - d) / d) * 0.5;
        a.x -= (b.x - a.x) * push * 0.4; a.y -= (b.y - a.y) * push * 0.4;
        b.x += (b.x - a.x) * push * 0.4; b.y += (b.y - a.y) * push * 0.4;
      }
    }
  }
  G.enemies = G.enemies.filter((e) => !e.dead && dist(e.x, e.y, G.player.x, G.player.y) < 1900);
}

export function updateProjectiles(G, dt, hooks) {
  for (const shot of G.projectiles) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    if (G.rng.chance(0.6)) {
      G.particles.push({ x: shot.x, y: shot.y, vx: 0, vy: 12, life: 0.3, maxLife: 0.3, color: '#3a3460', size: 5, gravity: 0 });
    }
    if (shot.hostile && dist(shot.x, shot.y, G.player.x, G.player.y - 18) < shot.radius + 18) {
      shot.life = 0;
      hooks.damagePlayer(shot.damage, Math.atan2(shot.vy, shot.vx));
    }
  }
  G.projectiles = G.projectiles.filter((s) => s.life > 0);
}

export function updateParticles(G, dt) {
  for (const particle of G.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += (particle.gravity || 0) * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const ring of G.rings) { ring.life -= dt; ring.r += (ring.maxR - ring.r) * dt * 9; }
  G.rings = G.rings.filter((r) => r.life > 0);
  for (const floater of G.floaters) { floater.life -= dt; floater.y -= 42 * dt; }
  G.floaters = G.floaters.filter((f) => f.life > 0);
}

export function updatePickups(G, dt, hooks) {
  for (const pickup of G.pickups) {
    pickup.life -= dt;
    pickup.bob += dt * 4;
    const d = dist(pickup.x, pickup.y, G.player.x, G.player.y);
    if (d < 130 && d > 34) {
      pickup.x += ((G.player.x - pickup.x) / d) * 190 * dt;
      pickup.y += ((G.player.y - pickup.y) / d) * 190 * dt;
    }
    if (d <= 38) {
      pickup.life = 0;
      hooks.collect(pickup);
    }
  }
  G.pickups = G.pickups.filter((p) => p.life > 0);
}

/** Screen-space weather that changes with the region under the keeper. */
export function updateWeather(G, dt) {
  const region = regionAt(G.player.x, G.player.y).id;
  const kind = region === 'bamboo' ? 'leaf' : region === 'salt' ? 'saltrain'
    : region === 'volcano' ? 'ash' : G.darkness > 0.4 ? 'firefly' : 'pollen';
  G.weatherKind = kind;
  if (G.weather.length < 90 && G.rng.chance(0.75)) {
    G.weather.push({
      kind, x: G.rng.range(0, 1280), y: kind === 'firefly' || kind === 'pollen' ? G.rng.range(0, 720) : -14,
      vx: G.rng.range(-46, -14), vy: kind === 'saltrain' ? G.rng.range(330, 470) : G.rng.range(22, 64),
      size: G.rng.range(2, 5), phase: G.rng.range(0, 6),
    });
  }
  for (const drop of G.weather) {
    drop.phase += dt * 3;
    drop.x += (drop.vx + Math.sin(drop.phase) * 22) * dt;
    drop.y += drop.vy * dt;
    if (drop.kind === 'firefly' || drop.kind === 'pollen') drop.y += Math.cos(drop.phase * 0.7) * 14 * dt;
  }
  G.weather = G.weather.filter((d) => d.y < 750 && d.x > -40 && d.x < 1340);
  G.weather = G.weather.filter((d) => d.kind === kind || G.rng.chance(0.94));
}

export const clampHealth = (value, max) => clamp(value, 0, max);
