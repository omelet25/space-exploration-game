// render.js — everything the pilot sees. Farlight Survey is drawn with
// plain canvas paths: a seeded starfield and nebula behind a chart of
// hand-drawn bodies, the ship with its engine flame, and HUD panels that
// keep the resources (fuel, hull, data) and the survey log on screen at
// all times — the whole state of the voyage readable in one glance.

import { VIEW_WIDTH, VIEW_HEIGHT, TANKS } from './config.js';
import { makeRng, rngRange } from './random.js';
import { formatClock } from './log.js';
import { surveyedCount } from './world.js';

export const INK = '#dfe9ff';
export const DIM = '#8fa3c8';
export const CYAN = '#7fd4ff';
export const AMBER = '#ffc46b';
export const GREEN = '#8dffb0';
export const RED = '#ff8d7d';
export const PANEL = 'rgba(8, 14, 30, 0.78)';
export const PANEL_EDGE = 'rgba(127, 212, 255, 0.35)';

// Paint the unmoving deep background once onto its own canvas: nebula
// washes first, then two depths of stars, a few of them with sparkle.
export function createBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(20261204);
  ctx.fillStyle = '#04060d';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const nebulaColours = ['rgba(38,64,140,', 'rgba(84,40,120,', 'rgba(16,90,110,', 'rgba(90,50,30,'];
  for (let i = 0; i < 16; i++) {
    const x = rngRange(rng, 0, VIEW_WIDTH);
    const y = rngRange(rng, 0, VIEW_HEIGHT);
    const r = rngRange(rng, 120, 340);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const colour = nebulaColours[i % nebulaColours.length];
    grad.addColorStop(0, `${colour}0.16)`);
    grad.addColorStop(1, `${colour}0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 300; i++) {
    const x = rngRange(rng, 0, VIEW_WIDTH);
    const y = rngRange(rng, 0, VIEW_HEIGHT);
    const r = rngRange(rng, 0.4, 1.5);
    ctx.globalAlpha = rngRange(rng, 0.25, 0.95);
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

// ---- small drawing helpers -------------------------------------------

// A translucent HUD panel with a hairline edge.
export function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

// Word-wrap `text` to `maxWidth` and draw it from (x, y); returns the y
// just past the last line drawn. Long words are left whole.
export function drawWrapped(ctx, text, x, y, maxWidth, lineHeight, maxLines = 99) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(trial).width > maxWidth && line !== '') {
      if (lines >= maxLines) return y;
      ctx.fillText(line, x, y);
      y += lineHeight;
      lines++;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line !== '' && lines <= maxLines) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

// A labelled resource bar: name on the left, value on the right, and a
// fill that turns amber, then red, as the tank runs dry.
export function drawBar(ctx, x, y, w, label, value, max) {
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(label, x, y + 4);
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + w, y + 4);
  ctx.textAlign = 'left';
  const ratio = Math.max(0, Math.min(1, value / max));
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y + 9, w, 8);
  ctx.fillStyle = ratio > 0.45 ? GREEN : ratio > 0.2 ? AMBER : RED;
  ctx.fillRect(x, y + 9, w * ratio, 8);
}

// ---- the bodies on the chart ------------------------------------------

function bodyLabel(ctx, site, state) {
  const known = state.chartRevealed || site.scanned || site.surveyed;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = site.surveyed ? GREEN : known ? INK : DIM;
  const label = known ? site.name : 'Uncharted body';
  ctx.fillText(label, site.x, site.y + site.radius + 16);
  if (site.surveyed) {
    ctx.fillStyle = GREEN;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('✓ surveyed', site.x, site.y + site.radius + 31);
  } else if (site.scanned) {
    ctx.fillStyle = CYAN;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText('scanned', site.x, site.y + site.radius + 30);
  }
  ctx.textAlign = 'left';
}

function drawPlanetBase(ctx, x, y, r, inner, outer) {
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Each kind of body gets its own silhouette, so the chart reads at a
// glance: ice, crystal, jungle, hardware and stranger things.
export function drawSite(ctx, site, state, time) {
  const { x, y, radius: r } = site;
  if (site.id === 'vess') {
    drawPlanetBase(ctx, x, y, r, '#dff4ff', '#5f96c4');
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [dx, dy, s] of [[-6, -4, 4], [5, 3, 5], [0, 8, 3]]) {
      ctx.beginPath(); ctx.arc(x + dx, y + dy, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(190,235,255,0.5)';
    ctx.beginPath(); ctx.arc(x, y - r - 6, 3 + Math.sin(time * 2) * 1, 0, Math.PI * 2); ctx.stroke();
  } else if (site.id === 'thren') {
    drawPlanetBase(ctx, x, y, r, '#e3ccff', '#6a3fa0');
    ctx.fillStyle = '#b98cff';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const bx = x + Math.cos(a) * r * 0.55;
      const by = y + Math.sin(a) * r * 0.55;
      ctx.beginPath();
      ctx.moveTo(bx, by - 9);
      ctx.lineTo(bx + 4, by + 3);
      ctx.lineTo(bx - 4, by + 3);
      ctx.closePath(); ctx.fill();
    }
  } else if (site.id === 'mire') {
    drawPlanetBase(ctx, x, y, r, '#c8ffb0', '#2e7d46');
    ctx.strokeStyle = 'rgba(220,255,190,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y, r * (0.35 + i * 0.22), 0.6 + i, 2.4 + i);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (site.id === 'ostra' || site.id === 'halo') {
    ctx.strokeStyle = '#aebfe0';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(174,191,224,0.8)';
    ctx.beginPath();
    ctx.moveTo(x - r * 1.5, y); ctx.lineTo(x - r * 0.8, y);
    ctx.moveTo(x + r * 0.8, y); ctx.lineTo(x + r * 1.5, y);
    ctx.stroke();
  } else if (site.id === 'comet') {
    const tail = ctx.createLinearGradient(x, y, x - 90, y + 34);
    tail.addColorStop(0, 'rgba(210,240,255,0.55)');
    tail.addColorStop(1, 'rgba(210,240,255,0)');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x - 90, y + 30);
    ctx.lineTo(x, y + 8);
    ctx.closePath(); ctx.fill();
    drawPlanetBase(ctx, x, y, r, '#ffffff', '#8fb6cc');
  } else if (site.id === 'anomaly') {
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = `rgba(196,132,255,${0.75 - i * 0.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r - i * 4.5, time * (0.6 + i * 0.3) + i, time * (0.6 + i * 0.3) + i + 4.2);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  }
  bodyLabel(ctx, site, state);
}

export function drawStar(ctx, star, time) {
  const pulse = 1 + Math.sin(time * 1.4) * 0.03;
  const grad = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.radius * 3.1 * pulse);
  grad.addColorStop(0, 'rgba(255,244,200,0.95)');
  grad.addColorStop(0.25, 'rgba(255,205,110,0.55)');
  grad.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(star.x, star.y, star.radius * 3.1 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(star.x, star.y, star.radius * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.fillText('FARLIGHT', star.x, star.y + star.radius + 30);
  ctx.textAlign = 'left';
}

export function drawGate(ctx, gate, time) {
  ctx.save();
  ctx.translate(gate.x, gate.y);
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = gate.open ? '#ffc46b' : 'rgba(150,160,190,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, gate.radius, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * gate.radius * 0.72, Math.sin(a) * gate.radius * 0.72);
    ctx.lineTo(Math.cos(a) * gate.radius, Math.sin(a) * gate.radius);
    ctx.stroke();
  }
  ctx.restore();
  if (gate.open) {
    ctx.fillStyle = 'rgba(255,196,107,0.16)';
    ctx.beginPath(); ctx.arc(gate.x, gate.y, gate.radius * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = gate.open ? AMBER : DIM;
  ctx.fillText(gate.open ? 'THE FARLIGHT GATE — OPEN' : 'The Farlight Gate (sealed)', gate.x - 6, gate.y + gate.radius + 18);
  ctx.textAlign = 'left';
}

export function drawAnchorage(ctx, anchorage, time) {
  const { x, y } = anchorage;
  ctx.strokeStyle = '#9fb6dd';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 10, y - 7, 20, 14);
  ctx.beginPath();
  ctx.moveTo(x - 16, y); ctx.lineTo(x - 10, y);
  ctx.moveTo(x + 10, y); ctx.lineTo(x + 16, y);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = Math.sin(time * 3) > 0 ? '#8dffb0' : '#2e5d43';
  ctx.beginPath(); ctx.arc(x, y - 12, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.fillText("Kestrel's Anchorage", x, y + 26);
  ctx.textAlign = 'left';
}

// The ship: a bright dart with a cockpit bead and, under burn, a flame
// whose length follows the throttle and flickers with the frame clock.
export function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  if (ship.thrusting > 0.05) {
    const flame = 12 + ship.thrusting * 16 + Math.sin(time * 41) * 3;
    const grad = ctx.createLinearGradient(-10, 0, -10 - flame, 0);
    grad.addColorStop(0, 'rgba(255,220,150,0.95)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(-10 - flame, 0);
    ctx.lineTo(-9, 4);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#e8f2ff';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-9, 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath(); ctx.arc(4, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---- the HUD ------------------------------------------------------------

function drawTopBar(ctx, state) {
  ctx.fillStyle = 'rgba(6, 10, 22, 0.85)';
  ctx.fillRect(0, 0, VIEW_WIDTH, 44);
  ctx.fillStyle = CYAN;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('FARLIGHT SURVEY', 14, 28);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('survey ship Kestrel · one chart, seven wonders, one way onward', 190, 28);
  ctx.textAlign = 'right';
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.fillStyle = INK;
  ctx.fillText(formatClock(state.clock), VIEW_WIDTH - 330, 28);
  ctx.fillStyle = AMBER;
  ctx.fillText(`DATA ${state.data}`, VIEW_WIDTH - 218, 28);
  ctx.fillStyle = GREEN;
  ctx.fillText(`FOUND ${surveyedCount(state.world)}/7`, VIEW_WIDTH - 108, 28);
  ctx.fillStyle = state.shards >= 2 ? AMBER : DIM;
  ctx.fillText(`SHARDS ${state.shards}/2`, VIEW_WIDTH - 14, 28);
  ctx.textAlign = 'left';
}

function drawResourcePanel(ctx, state) {
  drawPanel(ctx, 10, 54, 168, 208);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('SHIP', 22, 76);
  drawBar(ctx, 22, 92, 144, 'FUEL', state.ship.fuel, TANKS.fuelMax);
  drawBar(ctx, 22, 126, 144, 'HULL', state.ship.hull, 100);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = state.hasBiofilter ? GREEN : DIM;
  ctx.fillText(state.hasBiofilter ? '◈ Biofilter fitted' : '◇ No biofilter', 22, 168);
  ctx.fillStyle = state.chartRevealed ? GREEN : DIM;
  ctx.fillText(state.chartRevealed ? '◈ Full chart aboard' : '◇ Partial chart', 22, 190);
  ctx.fillStyle = state.world.gate.open ? AMBER : DIM;
  ctx.fillText(state.world.gate.open ? '◈ Gate open' : '◇ Gate sealed', 22, 212);
  ctx.fillStyle = DIM;
  ctx.fillText(state.ship.course ? 'Autopilot engaged' : 'Manual flight', 22, 240);
}

function drawLogPanel(ctx, state) {
  drawPanel(ctx, 1040, 54, 230, 470);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('SURVEY LOG', 1054, 76);
  let y = 98;
  for (const entry of state.log.entries.slice(0, 9)) {
    if (y > 500) break;
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillStyle = entry.kind === 'discovery' ? AMBER : entry.kind === 'warning' ? RED : INK;
    const title = entry.title.length > 30 ? `${entry.title.slice(0, 29)}…` : entry.title;
    ctx.fillText(title, 1054, y);
    ctx.font = '500 11px ui-monospace, monospace';
    ctx.fillStyle = DIM;
    ctx.fillText(entry.stamp, 1054, y + 13);
    y += 34;
    if (entry.kind === 'discovery') {
      ctx.font = '500 11.5px system-ui, sans-serif';
      ctx.fillStyle = '#b9c8e8';
      y = drawWrapped(ctx, entry.text, 1054, y + 2, 202, 14, 3) + 8;
    }
  }
  if (state.log.entries.length === 0) {
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText('No entries yet. Go and find things.', 1054, y);
  }
}

// The card for whatever the ship is near or flying to: what it is, what
// the sensors say, and what the pilot can do about it right now.
function drawTargetCard(ctx, state) {
  const card = state.targetCard;
  if (!card) return;
  drawPanel(ctx, 190, 556, 420, 108);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(card.title, 206, 582);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText(card.kind, 206, 600);
  ctx.font = '500 12.5px system-ui, sans-serif';
  ctx.fillStyle = '#b9c8e8';
  drawWrapped(ctx, card.body, 206, 618, 388, 15, 2);
  if (card.action) {
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = AMBER;
    ctx.fillText(card.action, 206, 652);
  }
}

function drawBottomBar(ctx, state) {
  ctx.fillStyle = 'rgba(6, 10, 22, 0.85)';
  ctx.fillRect(0, 678, VIEW_WIDTH, 42);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('W thrust · A D steer · S brake · Q scan · E survey · Tab codex · click a body: autopilot · M sound', 14, 704);
  if (state.message) {
    ctx.font = '700 13.5px system-ui, sans-serif';
    ctx.fillStyle = state.messageKind === 'warning' ? RED : GREEN;
    ctx.textAlign = 'right';
    ctx.fillText(state.message, VIEW_WIDTH - 14, 704);
    ctx.textAlign = 'left';
  }
}

function drawBanner(ctx, state) {
  const banner = state.banner;
  if (!banner) return;
  const w = 560;
  const x = (VIEW_WIDTH - w) / 2;
  drawPanel(ctx, x, 58, w, 112);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = GREEN;
  ctx.textAlign = 'center';
  ctx.fillText('— DISCOVERY —', VIEW_WIDTH / 2, 80);
  ctx.font = '700 19px Georgia, serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(banner.title, VIEW_WIDTH / 2, 106);
  ctx.font = '500 12.5px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  drawWrapped(ctx, banner.text, x + 26, 128, w - 52, 15, 3);
  ctx.textAlign = 'left';
}

// One frame of the voyage itself: chart, bodies, ship, then the HUD.
export function drawFlight(ctx, state, backdrop) {
  ctx.drawImage(backdrop, 0, 0);
  drawStar(ctx, state.star, state.time);
  drawGate(ctx, state.world.gate, state.time);
  drawAnchorage(ctx, state.world.anchorage, state.time);
  for (const site of state.world.sites) drawSite(ctx, site, state, state.time);
  if (state.ship.course) {
    ctx.strokeStyle = 'rgba(127,212,255,0.45)';
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(state.ship.course.x, state.ship.course.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = CYAN;
    ctx.beginPath(); ctx.arc(state.ship.course.x, state.ship.course.y, 7, 0, Math.PI * 2); ctx.stroke();
  }
  if (state.scanPulse) {
    const p = state.scanPulse;
    ctx.strokeStyle = `rgba(127,212,255,${0.65 * (1 - p.age / p.life)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(state.ship.x, state.ship.y, p.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }
  drawShip(ctx, state.ship, state.time);
  if (state.surveySite) {
    const site = state.surveySite;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(site.x, site.y, site.radius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * site.surveyProgress);
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  drawTopBar(ctx, state);
  drawResourcePanel(ctx, state);
  drawLogPanel(ctx, state);
  drawTargetCard(ctx, state);
  drawBottomBar(ctx, state);
  drawBanner(ctx, state);
}

// ---- the other screens ---------------------------------------------------

export function drawTitle(ctx, state, backdrop) {
  ctx.drawImage(backdrop, 0, 0);
  drawStar(ctx, state.star, state.time);
  for (const site of state.world.sites) drawSite(ctx, site, state, state.time);
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.font = '700 64px Georgia, serif';
  ctx.fillStyle = '#f4e9c8';
  ctx.fillText('FARLIGHT SURVEY', VIEW_WIDTH / 2, 218);
  ctx.font = '500 19px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('Chart a forgotten system. Mind your fuel. Write down what you find.', VIEW_WIDTH / 2, 258);
  ctx.font = '500 15px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const lines = [
    'Seven bodies circle the star Farlight, and every one of them is hiding something.',
    'Scan them, fly to them, survey them — each discovery changes what you can do next:',
    'fuel in a moon\'s geysers, charts in a dead relay, shards that wake a sleeping gate.',
    'Find both shards, open the Farlight Gate, and take the Kestrel through.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 312 + i * 24));
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText('Click, or press Enter, to launch', VIEW_WIDTH / 2, 448);
  ctx.font = '500 13.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText('W A S D or arrow keys fly by hand · Q scans · E surveys · click any body and the autopilot flies you there', VIEW_WIDTH / 2, 486);
  ctx.fillText('Strand the ship with an empty tank, or break her hull, and the voyage ends early.', VIEW_WIDTH / 2, 510);
  ctx.textAlign = 'left';
}

export function drawCodex(ctx, state, backdrop) {
  ctx.drawImage(backdrop, 0, 0);
  ctx.fillStyle = 'rgba(3, 5, 12, 0.82)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.font = '700 30px Georgia, serif';
  ctx.fillStyle = '#f4e9c8';
  ctx.fillText('SURVEY CODEX', 60, 66);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`${surveyedCount(state.world)} of 7 sites surveyed · ${state.data} data banked · Tab or Esc to return to the chart`, 60, 92);
  // Left column: the discoveries, in full.
  let y = 132;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('DISCOVERIES', 60, y);
  y += 10;
  const found = state.log.discoveries();
  if (found.length === 0) {
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText('Nothing yet. The system is patient; be curious faster.', 60, y + 22);
  }
  for (const entry of found) {
    y += 26;
    ctx.font = '700 16px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText(entry.title, 60, y);
    ctx.font = '500 13.5px system-ui, sans-serif';
    ctx.fillStyle = INK;
    y = drawWrapped(ctx, entry.text, 60, y + 19, 560, 18, 3) + 8;
  }
  // Right column: the registry of sites and their state.
  let ry = 132;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = CYAN;
  ctx.fillText('CHART REGISTRY', 680, ry);
  for (const site of state.world.sites) {
    ry += 34;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = site.surveyed ? GREEN : INK;
    ctx.fillText(site.surveyed ? `✓ ${site.name}` : site.name, 680, ry);
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const status = site.surveyed ? 'surveyed' : site.scanned ? 'scanned' : state.chartRevealed ? 'charted' : 'uncharted';
    ctx.fillText(`${site.kind} · ${status}`, 680, ry + 17);
  }
  ry += 40;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = state.world.gate.open ? AMBER : DIM;
  ctx.fillText(state.world.gate.open ? 'The Farlight Gate — OPEN' : 'The Farlight Gate — sealed', 680, ry);
}

export function drawSummary(ctx, state, backdrop) {
  ctx.drawImage(backdrop, 0, 0);
  ctx.fillStyle = 'rgba(3, 5, 12, 0.78)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const result = state.result;
  ctx.textAlign = 'center';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillStyle = result.won ? '#f4e9c8' : RED;
  ctx.fillText(result.headline, VIEW_WIDTH / 2, 120);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(result.subline, VIEW_WIDTH / 2, 156);
  ctx.font = '600 19px ui-monospace, monospace';
  ctx.fillStyle = CYAN;
  const rows = [
    `Discoveries      ${result.found} of 7`,
    `Data banked      ${result.data}`,
    `Fuel remaining   ${Math.round(result.fuel)}`,
    `Hull integrity   ${Math.round(result.hull)}%`,
    `Mission time     ${formatClock(result.time)}`,
    `VOYAGE SCORE     ${result.score}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, VIEW_WIDTH / 2, 226 + i * 32));
  ctx.font = '700 20px Georgia, serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(`Rating: ${result.rating}`, VIEW_WIDTH / 2, 452);
  ctx.font = '500 14.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  const titles = state.log.discoveries().map((d) => d.title).join('  ·  ') || 'No discoveries — the system keeps its secrets.';
  ctx.textAlign = 'left';
  drawWrapped(ctx, titles, 240, 496, 800, 20, 3);
  ctx.textAlign = 'center';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = GREEN;
  ctx.fillText('Press Enter to fly again', VIEW_WIDTH / 2, 592);
  ctx.textAlign = 'left';
}

// Draw whichever screen the state machine is on.
export function drawScene(ctx, state, backdrop) {
  if (state.mode === 'title') drawTitle(ctx, state, backdrop);
  else if (state.mode === 'codex') drawCodex(ctx, state, backdrop);
  else if (state.mode === 'summary') drawSummary(ctx, state, backdrop);
  else drawFlight(ctx, state, backdrop);
}
