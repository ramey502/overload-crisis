// The little passenger is always the fourth ordinary offshore cat. The coat
// and accessory identify a family across voyages, never its mass or physics.
const coats = [4, 2, 3, 1, 0, 4, 2];
const valid = n => Number.isInteger(n) && n >= 0 && n < coats.length;
export const familyLook = guest => ({ guest, coat:coats[guest] });

// A badge alone (including one earned by boarding on an older build) is
// not proof of a rescue. Only an actual reunion can send a pilot tomorrow.
export function familyLog(stored, day) {
  const result = {};
  if (!stored || !Number.isSafeInteger(stored.day) || stored.day > day) return result;
  const today = stored.day === day;
  if (valid(stored.waitingGuest)) result.waitingGuest = stored.waitingGuest;
  if (today && valid(stored.reunited)) result.reunited = stored.reunited;
  const pilot = today ? stored.pilot : stored.reunited;
  if (valid(pilot)) result.pilot = pilot;
  return result;
}

export function dressKitten(g, cat) {
  if (cat.id === g.harborSize + 3 && valid(g.guest)) Object.assign(cat, familyLook(g.guest));
}

export function startFamily(g, pilot) {
  if (!g.family) return;
  if (valid(pilot)) g.pilot = familyLook(pilot);
  const kitten = g.cats.find(cat => cat.id === g.harborSize + 3);
  if (kitten && valid(g.guest)) {
    dressKitten(g, kitten);
    g.kitten = kitten;
  }
}

export function prepareFamilyTrip(g, trip) {
  if (g.pilot) trip.pilot = g.pilot;
  if (g.kitten && trip.riders.includes(g.kitten)) {
    trip.kitten = g.kitten;
    return;
  }
  // A hesitant glance is cosmetic. Don't consume the weather's random stream
  // or play one over the approach of the gold boat.
  if (!g.sweep && !g.shyShown && trip.riders.length > 1 &&
      (g.railSeed + g.count * 7) % 5 === 0) {
    trip.shy = trip.riders.find(cat => !cat.fat);
    if (trip.shy) g.shyShown = true;
  }
}

export function tryTurnBack(g, trip, t) {
  if (!trip.pilot || g.turnUsed || g.sweep || trip.riders.length < 2 ||
      trip.riders.length !== trip.cats.length + 1) return;
  // Use only time the next boat can't need. No change to the landing clock,
  // weather, gold-flag boat, or angle needed to send the last passenger.
  const earliest = g.next - trip.start + (g.nextPickup - g.count - 1) * 1.23;
  const until = Math.min(t + .8, earliest - .91);
  if (until - t < .46) return;
  trip.turnAt = t;
  trip.until = until;
  trip.exit = Math.max(trip.exit, until + .86);
  g.turnUsed = true;
  g.events.push({ type:'turn' });
}
