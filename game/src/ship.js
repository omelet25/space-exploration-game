// ship.js — the Kestrel: a small survey ship with honest physics. It has
// a position, a velocity it keeps until something changes it, and a
// heading it can rotate. Thrusters push along the heading (or, with the
// drift keys, sideways and backwards at half strength), and every push
// is paid for out of the fuel tank. There is no drag in space: braking
// is the pilot's own responsibility, which is the game.

import { SHIP, TANKS } from './config.js';

// A fresh ship, parked beside the anchorage with a full tank.
export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    heading: -Math.PI / 2,   // nose up the chart
    fuel: TANKS.fuelStart,
    hull: 100,
    thrusting: 0,            // 0..1 throttle applied this step, for flame and sound
    course: null,            // autopilot target {x, y, siteId} or null
    docked: false,
  };
}

// The ship's current speed in px per second.
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// Distance from the ship to a point.
export function distanceTo(ship, x, y) {
  return Math.hypot(x - ship.x, y - ship.y);
}

// Advance the ship one fixed step. `controls` is the merged keyboard and
// autopilot wish for this step: {turn: -1..1, main: 0..1, lateral: -1..1}.
// Returns the throttle actually burned so the caller can pay for it.
// The tank rules the thrusters: a burn the fuel left cannot pay for in
// full does not happen at all, so an empty ship only ever drifts.
export function stepShip(ship, controls, dt, chart) {
  if (controls.turn !== 0) {
    ship.heading += controls.turn * SHIP.turnRate * dt;
  }

  let ax = 0;
  let ay = 0;
  let throttle = 0;
  const cos = Math.cos(ship.heading);
  const sin = Math.sin(ship.heading);
  if (controls.main > 0) {
    ax += cos * SHIP.thrustAccel * controls.main;
    ay += sin * SHIP.thrustAccel * controls.main;
    throttle = Math.max(throttle, controls.main);
  }
  if (controls.lateral !== 0) {
    // Drift jets: sideways at half strength, for easing up to a site.
    ax += -sin * SHIP.thrustAccel * 0.5 * controls.lateral;
    ay += cos * SHIP.thrustAccel * 0.5 * controls.lateral;
    throttle = Math.max(throttle, Math.abs(controls.lateral) * 0.5);
  }

  // No fuel for this step's burn, no burn: the wish is refused whole
  // rather than partly honoured, whichever control asked for it — the
  // pilot's keys and the flight computer are paid from the same tank.
  if (throttle > 0 && ship.fuel < throttle * TANKS.burnPerSecond * dt) {
    ax = 0;
    ay = 0;
    throttle = 0;
  }

  ship.vx += ax * dt;
  ship.vy += ay * dt;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.thrusting = throttle;

  // The chart's edge is patrolled by nothing but good sense: a soft wall
  // bleeds velocity rather than letting the ship leave the map.
  if (ship.x < chart.minX) { ship.x = chart.minX; ship.vx = Math.max(0, ship.vx); }
  if (ship.x > chart.maxX) { ship.x = chart.maxX; ship.vx = Math.min(0, ship.vx); }
  if (ship.y < chart.minY) { ship.y = chart.minY; ship.vy = Math.max(0, ship.vy); }
  if (ship.y > chart.maxY) { ship.y = chart.maxY; ship.vy = Math.min(0, ship.vy); }

  const burn = throttle * TANKS.burnPerSecond * dt;
  ship.fuel = Math.max(0, ship.fuel - burn);
  return burn;
}

// Work out the controls the flight computer would give for the ship's
// current course: aim the nose along the burn the ship needs, and burn
// just hard enough to arrive slow rather than fast. The desired velocity
// shrinks as the target nears, so the ship settles instead of orbiting.
// `obstacles` are the solid bodies it must not fly through on the way;
// one lying close ahead bends the wanted velocity around itself, so a
// straight-line course no longer clips whatever sits between the ship
// and its destination.
export function autopilotControls(ship, autopilot, obstacles = []) {
  const idle = { turn: 0, main: 0, lateral: 0 };
  if (!ship.course) return idle;
  const dx = ship.course.x - ship.x;
  const dy = ship.course.y - ship.y;
  const dist = Math.hypot(dx, dy);
  // A course to a body is parked off its edge, not flown into it: the
  // hull stops the ship a few px short of the surface whatever happens,
  // so a course that only counted as arrived at the surface itself
  // would never end — the computer would lean on the body and burn the
  // tank dry against it. The parking shell sits at a standoff the ship
  // can genuinely reach, well inside survey range, and the room left
  // to travel is measured to that shell.
  const edge = ship.course.edge ?? 0;
  const standoff = edge > 0 ? autopilot.standoff : 0;
  const room = dist - edge - standoff;
  const speed = shipSpeed(ship);
  if (room < autopilot.stopRadius && speed < autopilot.stopSpeed) {
    ship.course = null;
    return idle;
  }
  // Wanted velocity: toward the target, capped by how much room is left
  // to brake in — the closer the shell, the gentler the approach, down
  // to a dead stop on it. There is no minimum speed: a floor here would
  // keep the ship pressing inward long after it should be parked.
  const wantSpeed = Math.min(autopilot.cruiseSpeed, Math.max(0, room) * autopilot.approachSlope);
  let wvx = (dx / (dist || 1)) * wantSpeed;
  let wvy = (dy / (dist || 1)) * wantSpeed;
  // Bodies in the way push the wanted velocity sideways around
  // themselves: the nearer the ship would pass, the harder the push,
  // fading out at the lookahead so distant bodies change nothing. Only
  // a body the course line actually passes close by counts — measured
  // against the line to the target, not just the ship's position, so
  // the body the ship has just left does not shove it for leaving.
  for (const ob of obstacles) {
    const ox = ship.x - ob.x;
    const oy = ship.y - ob.y;
    const od = Math.hypot(ox, oy);
    const clear = ob.radius + SHIP.radius + autopilot.clearance;
    if (od < 1 || od >= clear + autopilot.lookahead) continue;
    const along = Math.max(0, Math.min(1,
      ((ob.x - ship.x) * dx + (ob.y - ship.y) * dy) / ((dist || 1) * (dist || 1))));
    if (Math.hypot(ship.x + dx * along - ob.x, ship.y + dy * along - ob.y) >= clear) continue;
    const push = (1 - Math.max(0, od - clear) / autopilot.lookahead) * wantSpeed;
    wvx += (ox / od) * push;
    wvy += (oy / od) * push;
  }
  // Deflection steers the burn; it never adds to it. Whatever the
  // pushes summed to, the ship is not asked to fly faster than the
  // approach speed the room ahead allows.
  const wanted = Math.hypot(wvx, wvy);
  if (wanted > wantSpeed && wanted > 0) {
    wvx *= wantSpeed / wanted;
    wvy *= wantSpeed / wanted;
  }
  const dvx = wvx - ship.vx;
  const dvy = wvy - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv < 2) return idle;
  // Steer the nose toward the needed burn, then throttle by its size.
  const wantHeading = Math.atan2(dvy, dvx);
  let diff = wantHeading - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-1, Math.min(1, diff * 4));
  const aligned = Math.max(0, Math.cos(diff));
  const main = Math.min(1, (dv / (autopilot.cruiseAccel * 0.45)) * aligned + (aligned > 0.9 ? 0.12 : 0));
  return { turn, main, lateral: 0 };
}
