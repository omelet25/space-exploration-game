// config.js — every tuning number for Farlight Survey in one place, so the
// feel of the ship and the pressure of the fuel tank can be adjusted
// without hunting through the game logic.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// The ship answers its thrusters honestly: thrust accelerates, nothing
// slows it down but its own retro burn, and arriving somewhere is a
// piloting problem, not a teleport.
export const SHIP = {
  thrustAccel: 150,        // px per second^2 at full throttle
  turnRate: 3.4,           // radians per second when steering by key
  maxSafeSpeed: 65,        // px per second: faster arrivals bruise the hull
  surveyMaxSpeed: 42,      // a survey channel only holds below this speed
  radius: 11,              // collision and drawing size of the hull
};

// Fuel is the argument the whole game is about. The tank, the burn rate
// and the cost of a scan are set so a careless pilot can strand the ship
// and a careful one finishes with a margin worth bragging about.
export const TANKS = {
  fuelStart: 100,
  fuelMax: 120,
  burnPerSecond: 5.2,      // at full throttle; partial thrust burns less
  scanCost: 2,             // one sensor pulse
  scanRange: 300,          // px a pulse reaches
  surveySeconds: 3,        // channel time to complete one survey
};

// Autopilot is the mouse's half of the controls: click a body and the ship
// flies itself there on a thrifty arc, though never quite as fast as a
// pilot who trusts the manual thrusters. It parks off a body's edge, at
// a standoff the hull can actually reach, instead of pressing against
// the surface it can never pass.
export const AUTOPILOT = {
  cruiseAccel: 105,
  cruiseSpeed: 100,        // fastest the flight computer will ever fly
  approachSlope: 0.8,      // wanted speed per px of room left to brake in
  standoff: 18,            // bodies are parked this far off their edge
  stopRadius: 6,           // this close to the parking shell counts as arrived
  stopSpeed: 9,
  clearance: 16,           // extra room the flight computer gives bodies in its way
  lookahead: 70,           // how far out a body in the way starts bending the course
};

// The mission clock never stops, and the voyage is scored on what was
// found, what it was worth, and what is left in the tank at the end.
export const SCORING = {
  dataPerDiscovery: 10,    // base data value before a site's own bonus
  fuelBonusPerUnit: 2,     // score for every unit of fuel unspent
  hullBonusPerUnit: 1,
  secondsPenalty: 1,       // score lost per mission second
};

// The playable system: the star sits mid-chart and every body is placed
// inside this box, clear of the HUD panels at the screen edges.
export const CHART = {
  minX: 190,
  maxX: 1024,
  minY: 74,
  maxY: 648,
  starX: 622,
  starY: 344,
  starRadius: 27,
};
