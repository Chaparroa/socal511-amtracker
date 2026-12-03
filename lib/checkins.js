// Fixed check-ins before a train's scheduled arrival at the rider's stop.
// Always sent, on time or late, and never after the scheduled arrival.
export const CHECKINS = [45, 30, 15, 0];

const EARLY_MIN = 1.5; // the cron tick nearest a check-in wins, so allow slightly early
const GRACE_MIN = 8;   // if a tick or live estimate is missed, retry this long
const FINAL_GRACE_MIN = 2; // "at scheduled arrival" only needs to absorb one late tick

// Which check-in is due, given minutes until scheduled arrival (or null).
export function dueCheckin(minsLeft) {
  for (const c of CHECKINS) {
    const grace = c === 0 ? FINAL_GRACE_MIN : GRACE_MIN;
    if (minsLeft <= c + EARLY_MIN && minsLeft > c - grace) return c;
  }
  return null;
}

// Feed times carry the station's own UTC offset, so read the clock time directly.
export function clock(iso) {
  const [h, m] = iso.slice(11, 16).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}

export const scheduledAt = stop => stop?.schArr || stop?.schDep || null;
export const expectedAt  = stop => stop?.arr || stop?.dep || null;

// A long-distance train can have several days' runs live at once: use the run
// whose scheduled time at this stop is nearest to now.
export function pickRun(trains, station, nowMs) {
  let best = null;
  for (const train of trains || []) {
    const stop = (train.stations || []).find(s => s.code === station);
    const sch = scheduledAt(stop);
    if (!sch) continue;
    const gap = Math.abs(new Date(sch) - nowMs);
    if (!best || gap < best.gap) best = { stop, gap };
  }
  return best?.stop || null;
}

export function checkinMessage({ train, stationName, stop, checkin }) {
  const sch = scheduledAt(stop), exp = expectedAt(stop);
  const delay = Math.round((new Date(exp) - new Date(sch)) / 60000);
  const status = delay > 0 ? `${delay} min late`
    : delay < 0 ? `${-delay} min early` : 'on time';
  const when = checkin === 0 ? 'scheduled now' : `scheduled in ${checkin} min`;
  return {
    delay,
    title: `Train ${train}: ${status}`,
    body: stop.status === 'Station' || stop.status === 'Arrived'
      ? `It's at ${stationName} now (scheduled ${clock(sch)}).`
      : `Expected at ${stationName} ${clock(exp)}, ${when} (${clock(sch)}).`,
  };
}
