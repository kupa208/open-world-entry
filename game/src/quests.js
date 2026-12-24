// Villagers, dialogue and the six side quests, plus crafting. Each villager keeps a day
// post and walks home at night. Quests: carry a letter between villages, find a lost cat
// in the bamboo, mend a stranded boat, fetch fire salt, fetch festival paper, and race
// the courier to a lighthouse. Rewards feed the main quest: oil, health and a stronger staff.

import { NPCS, LANTERNS, RECIPES } from './config.js';
import { dist } from './random.js';
import { moveWithCollision, CAT_HOME, BOAT_POS } from './world.js';
import { floater, burst } from './entities.js';
import { sfx } from './audio.js';

export function createNpcs() {
  return NPCS.map((def) => ({
    def, x: def.post[0], y: def.post[1], radius: 15,
    tx: def.post[0], ty: def.post[1], waitT: 0, walkPhase: 0, facing: 1, moving: false,
  }));
}

export function updateNpcs(G, dt) {
  for (const npc of G.npcs) {
    if (G.dialogue && G.dialogue.npcId === npc.def.id) { npc.moving = false; continue; }
    if (npc.def.id === 'tiko' && G.quests.race === 1) {
      const target = LANTERNS[7];
      const d = dist(npc.x, npc.y, target.x, target.y);
      if (d < 64) {
        G.quests.race = 0;
        G.toast('Tiko reached Hill Steps first. Talk to him to race again.');
        sfx.denied();
      } else {
        const a = Math.atan2(target.y - npc.y, target.x - npc.x);
        moveWithCollision(G.world, npc, Math.cos(a) * 196 * dt, Math.sin(a) * 196 * dt);
        npc.walkPhase += dt * 11;
        npc.moving = true;
        npc.facing = Math.cos(a) < 0 ? -1 : 1;
      }
      continue;
    }
    npc.waitT -= dt;
    const anchor = G.darkness > 0.55 ? npc.def.home : npc.def.post;
    if (npc.waitT <= 0) {
      npc.waitT = G.rng.range(2.5, 6);
      npc.tx = anchor[0] + G.rng.range(-90, 90);
      npc.ty = anchor[1] + G.rng.range(-70, 70);
    }
    const d = dist(npc.x, npc.y, npc.tx, npc.ty);
    npc.moving = d > 14;
    if (npc.moving) {
      const a = Math.atan2(npc.ty - npc.y, npc.tx - npc.x);
      moveWithCollision(G.world, npc, Math.cos(a) * 74 * dt, Math.sin(a) * 74 * dt);
      npc.walkPhase += dt * 8;
      npc.facing = Math.cos(a) < 0 ? -1 : 1;
    }
  }
  // The lost cat meows more often as the keeper nears, a sound compass in the grove.
  if (G.quests.cat === 1 && !G.catCarried) {
    G.catMeowT -= dt;
    const d = dist(G.player.x, G.player.y, CAT_HOME.x, CAT_HOME.y);
    if (G.catMeowT <= 0 && d < 620) {
      G.catMeowT = d < 220 ? 1.6 : 3.4;
      sfx.meow();
      if (d < 300) floater(G, CAT_HOME.x, CAT_HOME.y - 40, 'mew!', '#ffffff');
    }
  }
  if (G.quests.race === 1) {
    G.raceT += dt;
    const target = LANTERNS[7];
    if (dist(G.player.x, G.player.y, target.x, target.y) < 72) completeQuest(G, 'race');
  }
}

function reward(G, text, apply) {
  apply();
  G.toast(text);
  sfx.quest();
}

export function completeQuest(G, questId) {
  if (G.quests[questId] !== 1) return;
  G.quests[questId] = 2;
  G.stats.questsDone += 1;
  const p = G.player;
  if (questId === 'letter') reward(G, 'Quest complete: A Letter for the Mayor. +6 Lamp Oil', () => { G.inv.oil += 6; });
  if (questId === 'cat') reward(G, 'Quest complete: Miso in the Bamboo. +4 Paper, +3 Oil', () => { G.inv.paper += 4; G.inv.oil += 3; G.catCarried = false; });
  if (questId === 'boat') reward(G, 'Quest complete: The Stranded Boat. +7 Lamp Oil', () => { G.inv.oil += 7; G.boatFixed = true; });
  if (questId === 'saltfetch') reward(G, 'Quest complete: Fire Salt for the Forge. Staff damage up, +2 Flares', () => { G.staffBonus += 8; p.flares += 2; });
  if (questId === 'paperfetch') reward(G, 'Quest complete: Paper for the Festival. +5 Oil, health restored', () => { G.inv.oil += 5; p.hp = p.maxHp; });
  if (questId === 'race') reward(G, 'Quest complete: Race to Hill Steps. +6 Lamp Oil', () => { G.inv.oil += 6; });
  burst(G, p.x, p.y - 30, '#ffd166', 26, 200, 0.9, 6);
  G.saveSoon = true;
}

/** Build the dialogue for talking to a villager, based on quest state and what you carry. */
export function talkTo(G, npc) {
  const def = npc.def;
  const state = G.quests[def.quest];
  const lines = [...def.lines];
  let action = null;
  if (def.id === 'lumi' && G.quests.letter === 1) {
    lines.push('A letter from Mara! She still writes like the tide, all at once. Here, oil for your road.');
    action = 'complete:letter';
  } else if (state === 0) {
    lines.push(def.offer);
    action = `accept:${def.quest}`;
  } else if (state === 1) {
    if (def.quest === 'cat' && G.catCarried) { lines.push(def.thanks); action = 'complete:cat'; }
    else if (def.quest === 'saltfetch' && G.inv.salt >= 3) { lines.push(def.thanks); action = 'complete:saltfetch'; }
    else if (def.quest === 'paperfetch' && G.inv.paper >= 4) { lines.push(def.thanks); action = 'complete:paperfetch'; }
    else lines.push(questReminder(G, def.quest));
  } else {
    lines.push(def.thanks);
    if (G.litCount === 12) lines.push('Twelve lights, keeper. Tonight the whole island can see itself again.');
  }
  G.dialogue = { npcId: def.id, name: def.name, color: def.color, lines, page: 0, action };
  sfx.talk();
}

function questReminder(G, questId) {
  if (questId === 'letter') return 'Mayor Lumi waits in Lantern City, up the hill road to the north east.';
  if (questId === 'cat') return G.catCarried ? 'You found her! Bring Miso here.' : 'Miso hides in the west grove. Follow her meows.';
  if (questId === 'boat') return `The boat waits on the south shore. Bamboo carried: ${Math.min(3, G.inv.bamboo)} of 3.`;
  if (questId === 'saltfetch') return `Fire Salt carried: ${Math.min(3, G.inv.salt)} of 3. Try the flats and the ash fields.`;
  if (questId === 'paperfetch') return `Paper carried: ${Math.min(4, G.inv.paper)} of 4. Reeds grow by the water.`;
  if (questId === 'race') return 'Run, keeper! Hill Steps Light, south east of the plaza.';
  return 'Safe roads, keeper.';
}

/** Apply the dialogue final action: accept a quest, or hand in what the quest needed. */
export function applyDialogueAction(G) {
  const action = G.dialogue && G.dialogue.action;
  if (!action) return;
  const [kind, questId] = action.split(':');
  if (kind === 'accept') {
    G.quests[questId] = 1;
    if (questId === 'race') G.raceT = 0;
    const npc = NPCS.find((n) => n.quest === questId);
    G.toast(`New quest: ${npc.questTitle}`);
    sfx.quest();
  } else if (kind === 'complete') {
    if (questId === 'saltfetch') G.inv.salt -= 3;
    if (questId === 'paperfetch') G.inv.paper -= 4;
    completeQuest(G, questId);
  }
  G.saveSoon = true;
}

/** Where the quest marker points: an active side quest first, else the nearest dark light. */
export function questTarget(G) {
  const npcPos = (id) => { const n = G.npcs.find((v) => v.def.id === id); return { x: n.x, y: n.y }; };
  if (G.quests.letter === 1) return { ...npcPos('lumi'), label: 'Deliver the letter to Mayor Lumi' };
  if (G.quests.cat === 1) return G.catCarried
    ? { ...npcPos('fen'), label: 'Return Miso to Old Fen' }
    : { x: CAT_HOME.x, y: CAT_HOME.y, label: 'Find Miso in the Bamboo Forest' };
  if (G.quests.boat === 1) return { x: BOAT_POS.x, y: BOAT_POS.y, label: `Mend the stranded boat (${Math.min(3, G.inv.bamboo)}/3 Bamboo)` };
  if (G.quests.saltfetch === 1) return G.inv.salt >= 3
    ? { ...npcPos('bram'), label: 'Bring 3 Fire Salt to Bram' }
    : { x: 2880, y: 1960, label: `Gather Fire Salt (${Math.min(3, G.inv.salt)}/3)` };
  if (G.quests.paperfetch === 1) return G.inv.paper >= 4
    ? { ...npcPos('lumi'), label: 'Bring 4 Paper to Mayor Lumi' }
    : { x: 720, y: 1980, label: `Gather Paper (${Math.min(4, G.inv.paper)}/4)` };
  if (G.quests.race === 1) return { x: LANTERNS[7].x, y: LANTERNS[7].y, label: 'Race Tiko to Hill Steps Light!' };
  let best = null, bestD = Infinity;
  LANTERNS.forEach((lantern, i) => {
    if (G.lit[i]) return;
    const d = dist(G.player.x, G.player.y, lantern.x, lantern.y);
    if (d < bestD) { bestD = d; best = lantern; }
  });
  if (best) return { x: best.x, y: best.y, label: `Relight the ${best.name} (${G.litCount}/12)` };
  return { x: 1800, y: 1240, label: 'All twelve lights burn. Lanternwild is safe.' };
}

export function canCraft(G, recipe) {
  if (recipe.id === 'lamp' && G.player.lampLevel >= 3) return false;
  return Object.entries(recipe.cost).every(([item, amount]) => G.inv[item] >= amount);
}

export function doCraft(G, recipe) {
  if (!canCraft(G, recipe)) { sfx.denied(); G.toast(`Not enough materials for ${recipe.name}.`); return false; }
  for (const [item, amount] of Object.entries(recipe.cost)) G.inv[item] -= amount;
  const p = G.player;
  if (recipe.id === 'lamp') { p.lampLevel += 1; G.toast(`Brighter Lamp crafted. Light level ${p.lampLevel} of 3.`); }
  if (recipe.id === 'shield') { p.shield = 40; G.toast('Paper Shield crafted. It soaks 40 damage.'); }
  if (recipe.id === 'flare') { p.flares += 1; G.toast(`Signal Flare crafted. Flares carried: ${p.flares}. Press K.`); }
  if (recipe.id === 'tonic') { p.hp = Math.min(p.maxHp, p.hp + 45); G.toast('Salt Tonic drunk. Health mended.'); }
  burst(G, p.x, p.y - 26, '#ffd166', 16, 150, 0.7, 5);
  sfx.craft();
  G.saveSoon = true;
  return true;
}

export const recipeById = (id) => RECIPES.find((r) => r.id === id);
