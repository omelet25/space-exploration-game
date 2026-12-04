// world.js — the Farlight system itself: one patient star, a home
// anchorage, seven bodies worth flying to, and the gate that ends the
// voyage. Every site carries the discovery a survey will write into the
// log, and most discoveries change what the ship can do next — fuel
// salvaged, charts unfolded, a filter fitted, a shard that opens a lock.
// Positions are fixed and the chart is the whole screen, so a pilot can
// plan a route the way a navigator reads a map.

// What a survey needs before it may start, beyond simply arriving.
export const NEEDS = {
  none: 'none',
  biofilter: 'biofilter',   // the comet's radiation tail eats unshielded hulls
  twoShards: 'twoShards',   // the anomaly only answers a ship carrying both shards
};

// The sites, in the order a cautious pilot might visit them. `hint` is
// what a sensor pulse reports; `discovery` is what a finished survey
// finds, in the surveyor's own words for the log.
export const SITE_DEFS = [
  {
    id: 'vess',
    name: 'Vess',
    kind: 'Ice moon',
    x: 302, y: 178, radius: 17,
    needs: NEEDS.none,
    hint: 'Cryo-volcanic moon. Geysers vent refined volatiles into a thin plume.',
    discovery: {
      title: 'The Weeping Geysers of Vess',
      text: 'The geysers weep fuel. We skimmed the plume and condensed thirty units of volatiles straight into the tank.',
      data: 12,
    },
    effect: 'fuelSalvage',
  },
  {
    id: 'ostra',
    name: 'Ostra Relay',
    kind: 'Derelict relay',
    x: 428, y: 486, radius: 12,
    needs: NEEDS.none,
    hint: 'A dead relay station, still turning. Its memory banks may hold the old charts.',
    discovery: {
      title: 'The Star Charts of the Ostra Relay',
      text: 'The relay dreamed of ships for sixty years. Its charts name every body in the system — the chart on our bridge is complete now.',
      data: 14,
    },
    effect: 'revealChart',
  },
  {
    id: 'thren',
    name: 'Thren',
    kind: 'Crystal world',
    x: 768, y: 148, radius: 21,
    needs: NEEDS.none,
    hint: 'A world of resonant crystal. The formations ring at a frequency the ship can hear.',
    discovery: {
      title: 'The Singing Crystals of Thren',
      text: 'One crystal sang back when we pinged it. We cut it carefully: a resonance shard, warm in the hold, tuned to something far away.',
      data: 18,
    },
    effect: 'shard',
  },
  {
    id: 'mire',
    name: 'Mire',
    kind: 'Toxic world',
    x: 892, y: 428, radius: 20,
    needs: NEEDS.none,
    hint: 'Spore-choked jungles under green cloud. A filtered intake could breathe here safely.',
    discovery: {
      title: 'The Glass Orchids of Mire',
      text: 'Orchids of living glass filter the spores from the air. We grafted their weave into our intakes — a biofilter, grown rather than built.',
      data: 16,
    },
    effect: 'biofilter',
  },
  {
    id: 'halo',
    name: 'Halo Station',
    kind: 'Derelict station',
    x: 986, y: 238, radius: 14,
    needs: NEEDS.none,
    hint: 'A fuel depot that outlived its fleet. Manifest lists sealed cells — and a vault.',
    discovery: {
      title: 'The Halo Station Cache',
      text: 'Twenty-five units of fuel in sealed cells, and in the vault a second resonance shard, cut to the same impossible tuning as the first.',
      data: 18,
    },
    effect: 'fuelAndShard',
  },
  {
    id: 'comet',
    name: 'The Pale Comet',
    kind: 'Comet',
    x: 246, y: 508, radius: 11,
    needs: NEEDS.biofilter,
    hint: 'Its tail is a river of irradiated spores. Without a biofilter the survey will burn the hull.',
    discovery: {
      title: 'The Seed Ark of the Pale Comet',
      text: 'Frozen into the nucleus: a seed ark, older than the charts, still viable. Whatever planted it intended this system to bloom.',
      data: 24,
    },
    effect: 'ark',
  },
  {
    id: 'anomaly',
    name: 'Umbriel Anomaly',
    kind: 'Anomaly',
    x: 996, y: 560, radius: 16,
    needs: NEEDS.twoShards,
    hint: 'A fold in local space, shaped like a lock. It is listening for two tuned shards.',
    discovery: {
      title: 'The Umbriel Key',
      text: 'Both shards sang, the fold opened like an eye, and far across the system the Farlight Gate lit its ring. The way onward is open.',
      data: 26,
    },
    effect: 'openGate',
  },
];

// The gate is not a survey site: it is the exit. Sealed and dark until the
// Umbriel Anomaly is surveyed, then lit and waiting at the chart's edge.
export const GATE_DEF = {
  id: 'gate',
  name: 'The Farlight Gate',
  kind: 'Gate',
  x: 952, y: 92, radius: 20,
};

// Home: where every voyage starts, and the one place the tank can be
// topped up for free — slowly, while the mission clock keeps running.
export const ANCHORAGE_DEF = {
  id: 'anchorage',
  name: "Kestrel's Anchorage",
  kind: 'Home dock',
  x: 356, y: 336, radius: 13,
};

// Build a fresh, mutable copy of the system for one voyage. The defs
// above stay untouched, so restarting a mission resets every flag.
export function buildWorld() {
  const sites = SITE_DEFS.map((def) => ({
    ...def,
    scanned: false,
    surveyed: false,
    surveyProgress: 0,
  }));
  return {
    sites,
    gate: { ...GATE_DEF, open: false },
    anchorage: { ...ANCHORAGE_DEF },
  };
}

// Look up one site by its id inside a built world.
export function siteById(world, id) {
  return world.sites.find((site) => site.id === id) ?? null;
}

// How many of the seven survey sites have been completed.
export function surveyedCount(world) {
  return world.sites.filter((site) => site.surveyed).length;
}
