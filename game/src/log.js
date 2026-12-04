// log.js — the survey log: the ship's memory and the game's story. Every
// scan, landing and discovery is written here in the surveyor's voice,
// newest first, and the log is what the codex screen reads back to the
// pilot. A discovery entry carries its title and its full text; routine
// entries (departures, scans, warnings) are one honest line each.

export class SurveyLog {
  constructor() {
    this.entries = [];
  }

  // Record one entry. `kind` is 'note', 'scan', 'discovery' or 'warning';
  // `stamp` is the mission clock reading when it happened.
  add(kind, stamp, title, text) {
    this.entries.unshift({ kind, stamp, title, text });
    return this.entries[0];
  }

  // The discoveries only, in the order they were found.
  discoveries() {
    return this.entries.filter((entry) => entry.kind === 'discovery');
  }

  // Forget everything (a fresh voyage starts with a clean log).
  clear() {
    this.entries = [];
  }
}

// Format a mission-clock reading (seconds) the way the HUD shows it:
// T+MM:SS, zero-padded, never negative — the clock only runs forward,
// even when the voyage goes badly.
export function formatClock(totalSeconds) {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return `T+${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
