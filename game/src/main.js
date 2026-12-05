// main.js — Farlight Survey's state machine and game loop. Screens flow
// title → flight → (codex and back) → summary; inside flight, a fixed-
// step simulation flies the ship, burns the fuel, runs the surveys and
// writes the log. Discoveries are the plot: each one hands the pilot a
// new capability, and the voyage is won by spending them in the right
// order — charts, filter, shards, key, gate.

import { AUTOPILOT, CHART, SCORING, SHIP, TANKS } from './config.js';
import { buildWorld, siteById, surveyedCount } from './world.js';
import { createShip, stepShip, autopilotControls, shipSpeed, distanceTo } from './ship.js';
import { SurveyLog, formatClock } from './log.js';
import { createInput, anyHeld, takePressed } from './input.js';
import { createAudio } from './audio.js';
import { createBackdrop, drawScene } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const backdrop = createBackdrop();
const input = createInput(canvas);
const audio = createAudio();

// One voyage's whole state. `mode` picks the screen; everything else is
// the chart, the ship and what the pilot has managed to learn so far.
function createState() {
  return {
    mode: 'title',
    world: buildWorld(),
    star: { x: CHART.starX, y: CHART.starY, radius: CHART.starRadius },
    ship: null,
    log: new SurveyLog(),
    clock: 0,
    time: 0,
    data: 0,
    shards: 0,
    hasBiofilter: false,
    chartRevealed: false,
    scanPulse: null,
    surveySite: null,
    banner: null,
    message: '',
    messageKind: 'note',
    messageTtl: 0,
    targetCard: null,
    result: null,
    strandedTimer: 0,
    docked: false,
  };
}

let state = createState();

// Begin (or begin again): a parked ship, a full tank, an empty log with
// one line of orders in it.
function startMission() {
  state = createState();
  state.mode = 'flight';
  const home = state.world.anchorage;
  state.ship = createShip(home.x + 44, home.y + 6);
  state.log.add('note', formatClock(0), 'Underway', 'Orders: survey the Farlight system, bank what we find, and take the Kestrel through the gate.');
}

// ---- small state helpers -------------------------------------------------

function setMessage(text, kind = 'note', ttl = 4.5) {
  state.message = text;
  state.messageKind = kind;
  state.messageTtl = ttl;
}

// The closest site to the ship, and how far away its edge is.
function nearestSite(maxEdgeDistance = Infinity) {
  let best = null;
  let bestEdge = Infinity;
  for (const site of state.world.sites) {
    const edge = distanceTo(state.ship, site.x, site.y) - site.radius;
    if (edge < bestEdge) { best = site; bestEdge = edge; }
  }
  return bestEdge <= maxEdgeDistance ? { site: best, edge: bestEdge } : null;
}

const SURVEY_RANGE = 52;   // edge distance at which a survey can channel

// A sensor pulse: costs fuel, paints every site in range with what the
// sensors can tell, and writes the interesting ones into the log.
function fireScan() {
  const ship = state.ship;
  if (ship.fuel < TANKS.scanCost) {
    setMessage('Not enough fuel to spare for a sensor pulse.', 'warning');
    audio.warningBuzz();
    return;
  }
  ship.fuel -= TANKS.scanCost;
  state.scanPulse = { radius: 0, age: 0, life: 0.9 };
  audio.scanPing();
  let fresh = 0;
  for (const site of state.world.sites) {
    if (distanceTo(ship, site.x, site.y) <= TANKS.scanRange && !site.scanned) {
      site.scanned = true;
      fresh++;
    }
  }
  if (fresh > 0) {
    state.log.add('scan', formatClock(state.clock), 'Sensor pulse', `Pulse returned ${fresh} new contact${fresh === 1 ? '' : 's'} charted in range.`);
  } else {
    setMessage('Pulse returned nothing new in range.');
  }
}

// What blocks a survey of this site right now, or null if it may start.
function surveyBlocker(site) {
  if (site.surveyed) return 'Already surveyed.';
  if (!site.scanned) return 'Unscanned — pulse the sensors (Q) before digging.';
  if (site.needs === 'twoShards' && state.shards < 2) {
    return 'The fold ignores the ship. It is listening for two resonance shards.';
  }
  return null;
}

// E pressed beside a body: begin the channel, or explain why not.
function attemptSurvey() {
  const near = nearestSite(SURVEY_RANGE);
  if (!near) {
    setMessage('Nothing in survey range. Ease up to a body first.');
    return;
  }
  const blocker = surveyBlocker(near.site);
  if (blocker) {
    setMessage(blocker, 'warning');
    audio.warningBuzz();
    return;
  }
  state.surveySite = near.site;
  near.site.surveyProgress = 0;
}

// A finished survey: the discovery goes in the log under its own name,
// the data is banked, and the discovery's effect changes the voyage —
// this is where one find hands the pilot the next.
function completeSurvey(site, quiet = false) {
  site.surveyed = true;
  site.surveyProgress = 0;
  if (state.surveySite === site) state.surveySite = null;
  const found = site.discovery;
  state.data += found.data;
  state.log.add('discovery', formatClock(state.clock), found.title, found.text);
  switch (site.effect) {
    case 'fuelSalvage':
      state.ship.fuel = Math.min(TANKS.fuelMax, state.ship.fuel + 30);
      break;
    case 'revealChart':
      state.chartRevealed = true;
      break;
    case 'shard':
      state.shards += 1;
      break;
    case 'biofilter':
      state.hasBiofilter = true;
      break;
    case 'fuelAndShard':
      state.ship.fuel = Math.min(TANKS.fuelMax, state.ship.fuel + 25);
      state.shards += 1;
      break;
    case 'openGate':
      state.world.gate.open = true;
      break;
    default:
      break;
  }
  // The comet collects its toll from a ship with no biofilter.
  if (site.id === 'comet' && !state.hasBiofilter) {
    state.ship.hull = Math.max(0, state.ship.hull - 22);
    state.log.add('warning', formatClock(state.clock), 'Radiation burn', 'The comet\'s tail scoured the hull (-22). A biofilter would have made this clean.');
  }
  if (!quiet) {
    state.banner = { title: found.title, text: found.text, ttl: 6.5 };
    audio.discoveryChime();
  }
}

// The voyage ends three ways; all of them are scored and written up.
function finishMission(outcome) {
  const found = surveyedCount(state.world);
  const fuel = Math.max(0, state.ship.fuel);
  const hull = Math.max(0, state.ship.hull);
  const score = Math.max(0, Math.round(
    state.data * 10 + found * 40 + fuel * SCORING.fuelBonusPerUnit
    + hull * SCORING.hullBonusPerUnit - Math.floor(state.clock) * SCORING.secondsPenalty,
  ));
  const won = outcome === 'won';
  const rating = won && found === 7 ? 'First Cartographer of the Farlight'
    : won ? 'Gatebreaker'
    : found >= 5 ? 'Deep-Field Surveyor'
    : found >= 3 ? 'Chartmaker'
    : found >= 1 ? 'Wanderer' : 'Ghost Ship';
  state.result = {
    won,
    headline: won ? 'THE GATE TAKES THE KESTREL' : outcome === 'stranded' ? 'ADRIFT IN THE FARLIGHT DARK' : 'THE KESTREL BREAKS UP',
    subline: won ? 'Through the Farlight Gate, with the log full and the tanks unempty. A clean voyage.'
      : outcome === 'stranded' ? 'Out of fuel and out of drift, the Kestrel waits for a rescue that flies on no chart.'
      : 'The hull gave out among the wonders. The log, at least, will be recovered.',
    found, data: state.data, fuel, hull, time: state.clock, score, rating,
  };
  state.mode = 'summary';
  audio.setThrust(0);
}

// ---- flight simulation ---------------------------------------------------

// What the flight computer must not fly through: every solid body on
// the chart except the one the course is laid in for.
function courseObstacles(course) {
  const bodies = [
    { x: state.star.x, y: state.star.y, radius: state.star.radius },
    state.world.anchorage,
    ...state.world.sites,
  ];
  return bodies.filter((body) => Math.hypot(body.x - course.x, body.y - course.y) > 1);
}

// One fixed step of the voyage: orders in, physics on, consequences out.
function update(dt) {
  const ship = state.ship;
  state.clock += dt;

  // Hands on the keys override the flight computer, always.
  const turn = (anyHeld(input, ['KeyA', 'ArrowLeft']) ? -1 : 0) + (anyHeld(input, ['KeyD', 'ArrowRight']) ? 1 : 0);
  const mainBurn = anyHeld(input, ['KeyW', 'ArrowUp']) ? 1 : 0;
  const lateral = (anyHeld(input, ['KeyZ']) ? -1 : 0) + (anyHeld(input, ['KeyX']) ? 1 : 0);
  const braking = anyHeld(input, ['KeyS', 'ArrowDown']);
  if (turn !== 0 || mainBurn > 0 || lateral !== 0 || braking) ship.course = null;

  let controls;
  if (ship.course) {
    const course = ship.course;
    controls = autopilotControls(ship, AUTOPILOT, courseObstacles(course));
    // The flight computer letting go of a course means it has parked
    // the ship off the body it was sent to: say so, so the pilot knows
    // the survey can begin.
    if (!ship.course && course.siteId) {
      const site = siteById(state.world, course.siteId);
      if (site) setMessage(`Holding off ${site.name} — in survey range.`);
    }
  } else {
    controls = { turn, main: mainBurn, lateral };
  }
  stepShip(ship, controls, dt, CHART);

  // Retro burn: S kills velocity directly and pays for the privilege.
  if (braking && ship.fuel > 0) {
    const speed = shipSpeed(ship);
    if (speed > 0.5) {
      const slowed = Math.max(0, speed - 130 * dt);
      ship.vx *= slowed / speed;
      ship.vy *= slowed / speed;
      ship.fuel = Math.max(0, ship.fuel - TANKS.burnPerSecond * 0.8 * dt);
      ship.thrusting = Math.max(ship.thrusting, 0.5);
    }
  }

  collide(ship, state.star.x, state.star.y, state.star.radius, 'Farlight itself');
  for (const site of state.world.sites) collide(ship, site.x, site.y, site.radius, site.name);
  collide(ship, state.world.anchorage.x, state.world.anchorage.y, state.world.anchorage.radius, 'the Anchorage');

  // Docking at home: drift in slow and the tanks fill, unhurriedly.
  const home = state.world.anchorage;
  const homeEdge = distanceTo(ship, home.x, home.y) - home.radius;
  const dockedNow = homeEdge < 30 && shipSpeed(ship) < 30;
  if (dockedNow && ship.fuel < TANKS.fuelStart) {
    ship.fuel = Math.min(TANKS.fuelStart, ship.fuel + 5 * dt);
    if (!state.docked) {
      state.log.add('note', formatClock(state.clock), 'Docked', 'Alongside the Anchorage, topping the tanks while the clock runs.');
      audio.dockClunk();
    }
  }
  state.docked = dockedNow;

  // A survey channel only holds while the ship stays close and slow.
  if (state.surveySite) {
    const site = state.surveySite;
    const edge = distanceTo(ship, site.x, site.y) - site.radius;
    if (edge > SURVEY_RANGE + 14 || shipSpeed(ship) > SHIP.surveyMaxSpeed) {
      site.surveyProgress = 0;
      state.surveySite = null;
      setMessage('Survey interrupted — hold position, close and slow.', 'warning');
    } else {
      site.surveyProgress += dt / TANKS.surveySeconds;
      if (site.surveyProgress >= 1) completeSurvey(site);
    }
  }

  // The gate, once open, only asks the ship to arrive.
  const gate = state.world.gate;
  if (gate.open && distanceTo(ship, gate.x, gate.y) < gate.radius + 6) {
    finishMission('won');
    return;
  }

  // Running dry is only fatal when the drift dies with it.
  if (ship.fuel <= 0 && shipSpeed(ship) < 5 && !state.docked) {
    state.strandedTimer += dt;
    if (state.strandedTimer > 2.5) { finishMission('stranded'); return; }
  } else {
    state.strandedTimer = 0;
  }
  if (ship.hull <= 0) { finishMission('lost'); return; }

  if (state.scanPulse) {
    const pulse = state.scanPulse;
    pulse.age += dt;
    pulse.radius = TANKS.scanRange * (pulse.age / pulse.life);
    if (pulse.age >= pulse.life) state.scanPulse = null;
  }
  if (state.banner) {
    state.banner.ttl -= dt;
    if (state.banner.ttl <= 0) state.banner = null;
  }
  if (state.messageTtl > 0) {
    state.messageTtl -= dt;
    if (state.messageTtl <= 0) state.message = '';
  }
  buildTargetCard();
}

// Bounce the ship off a body; arriving too fast costs hull.
function collide(ship, x, y, radius, name) {
  const dx = ship.x - x;
  const dy = ship.y - y;
  const dist = Math.hypot(dx, dy);
  const minDist = radius + SHIP.radius - 2;
  if (dist >= minDist || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  ship.x = x + nx * minDist;
  ship.y = y + ny * minDist;
  const inward = -(ship.vx * nx + ship.vy * ny);
  if (inward > 0) {
    ship.vx += nx * inward * 1.45;
    ship.vy += ny * inward * 1.45;
    if (inward > SHIP.maxSafeSpeed) {
      const damage = Math.round((inward - SHIP.maxSafeSpeed) * 0.4);
      ship.hull = Math.max(0, ship.hull - damage);
      state.log.add('warning', formatClock(state.clock), 'Hard contact', `Struck ${name} at speed — hull -${damage}. Arrive slower.`);
      setMessage(`Hard contact with ${name}: hull -${damage}.`, 'warning');
      audio.warningBuzz();
    }
  }
}

// ---- presentation state --------------------------------------------------

// Decide what the target card says this frame: the body in survey range
// if there is one, else the body the autopilot is flying to.
function buildTargetCard() {
  const near = nearestSite(SURVEY_RANGE);
  let site = near ? near.site : null;
  if (!site && state.ship.course && state.ship.course.siteId) {
    site = siteById(state.world, state.ship.course.siteId);
  }
  if (!site) { state.targetCard = null; return; }
  const inRange = near !== null && near.site === site;
  let body;
  let action = null;
  if (site.surveyed) {
    body = `Surveyed. The log holds it as "${site.discovery.title}".`;
  } else if (!site.scanned && !state.chartRevealed) {
    body = 'Unscanned. A sensor pulse (Q) would say what sleeps here before the ship commits.';
  } else {
    body = site.hint;
    if (site.id === 'comet' && !state.hasBiofilter) body += ' Surveying unshielded will burn the hull.';
    if (inRange) {
      const blocker = surveyBlocker(site);
      action = blocker ?? 'E — Begin survey';
    } else if (state.ship.course && state.ship.course.siteId === site.id) {
      action = 'Autopilot course laid in — sit back, or take the keys.';
    } else {
      action = 'Click it to lay in an autopilot course.';
    }
  }
  state.targetCard = { title: site.name, kind: site.kind, body, action };
}

// ---- input at the screen level --------------------------------------------

function handlePressedKeys() {
  const pressed = takePressed(input);
  if (pressed.has('KeyM')) {
    setMessage(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
  }
  if (state.mode === 'title') {
    if (pressed.has('Enter') || pressed.has('Space')) startMission();
  } else if (state.mode === 'flight') {
    if (pressed.has('KeyQ')) fireScan();
    if (pressed.has('KeyE')) attemptSurvey();
    if (pressed.has('Tab') || pressed.has('KeyL')) state.mode = 'codex';
  } else if (state.mode === 'codex') {
    if (pressed.has('Tab') || pressed.has('Escape') || pressed.has('KeyL')) state.mode = 'flight';
  } else if (state.mode === 'summary') {
    if (pressed.has('Enter')) startMission();
  }
}

function handleClick() {
  if (!input.clickedAt) return;
  const click = input.clickedAt;
  input.clickedAt = null;
  audio.unlock();
  if (state.mode === 'title' || state.mode === 'summary') {
    startMission();
    return;
  }
  if (state.mode !== 'flight') return;
  // A click on a body lays a course to its edge; a click on empty space
  // is a course to that point of the chart.
  for (const site of state.world.sites) {
    if (Math.hypot(click.x - site.x, click.y - site.y) < site.radius + 16) {
      state.ship.course = { x: site.x, y: site.y, siteId: site.id, edge: site.radius };
      return;
    }
  }
  const gate = state.world.gate;
  if (Math.hypot(click.x - gate.x, click.y - gate.y) < gate.radius + 16) {
    state.ship.course = { x: gate.x, y: gate.y, siteId: null, edge: 0 };
    return;
  }
  const home = state.world.anchorage;
  if (Math.hypot(click.x - home.x, click.y - home.y) < home.radius + 16) {
    state.ship.course = { x: home.x, y: home.y, siteId: null, edge: home.radius };
    return;
  }
  state.ship.course = {
    x: Math.max(CHART.minX, Math.min(CHART.maxX, click.x)),
    y: Math.max(CHART.minY, Math.min(CHART.maxY, click.y)),
    siteId: null, edge: 0,
  };
}

// ---- the loop ---------------------------------------------------------------

const STEP = 1 / 120;
let lastStamp = performance.now();
let accumulator = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - lastStamp) / 1000);
  lastStamp = now;
  state.time += dt;
  handlePressedKeys();
  handleClick();
  if (state.mode === 'flight') {
    accumulator += dt;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
      if (state.mode !== 'flight') { accumulator = 0; break; }
    }
  }
  audio.setThrust(state.mode === 'flight' && state.ship ? state.ship.thrusting : 0);
  drawScene(ctx, state, backdrop);
  requestAnimationFrame(frame);
}

// ---- screenshot staging ------------------------------------------------------
// ?scene=<name> composes a genuine mid-voyage state out of the game's own
// functions — the same surveys, the same log — so a screenshot shows a
// moment real play reaches, arrived at quickly. It changes nothing about
// how the game plays without the parameter.

function applyScene(name) {
  if (!name) return;
  startMission();
  const doSurvey = (id) => {
    const site = siteById(state.world, id);
    site.scanned = true;
    completeSurvey(site, true);
  };
  if (name === 'cover') {
    doSurvey('vess');
    doSurvey('ostra');
    doSurvey('thren');
    state.clock = 214;
    state.ship.fuel = 67;
    const halo = siteById(state.world, 'halo');
    state.ship.x = 585;
    state.ship.y = 402;
    state.ship.vx = 34;
    state.ship.vy = -12;
    state.ship.heading = Math.atan2(-12, 34);
    state.ship.course = { x: halo.x, y: halo.y, siteId: 'halo', edge: halo.radius };
    state.scanPulse = { radius: 150, age: 0.45, life: 3 };
  } else if (name === 'discovery') {
    doSurvey('vess');
    doSurvey('ostra');
    state.clock = 186;
    state.ship.fuel = 74;
    const mire = siteById(state.world, 'mire');
    mire.scanned = true;
    state.ship.x = mire.x - 46;
    state.ship.y = mire.y + 20;
    state.ship.vx = 3;
    state.ship.vy = -2;
    completeSurvey(mire);
    state.banner.ttl = 9999;
  } else if (name === 'codex') {
    doSurvey('vess');
    doSurvey('ostra');
    doSurvey('thren');
    doSurvey('mire');
    state.clock = 243;
    state.mode = 'codex';
  } else if (name === 'summary') {
    for (const id of ['vess', 'ostra', 'thren', 'mire', 'halo', 'comet', 'anomaly']) doSurvey(id);
    state.clock = 486;
    state.ship.fuel = 41;
    finishMission('won');
  }
}

// ---- boot ---------------------------------------------------------------------

window.addEventListener('keydown', (event) => {
  if (event.code === 'Tab') event.preventDefault();
  audio.unlock();
});

// A handle for testing and screenshotting: the real state, and the same
// verbs the pilot's keys call.
window.farlight = {
  get state() { return state; },
  startMission,
  fireScan,
  attemptSurvey,
  surveyById(id) {
    const site = siteById(state.world, id);
    site.scanned = true;
    completeSurvey(site);
  },
};

applyScene(new URLSearchParams(location.search).get('scene'));
requestAnimationFrame(frame);
