import {
  CHALLENGE_VERSION,
  DAILY_RECORD_VERSION,
  SEQUENCE_VERSION,
  chinaDate,
  settledHaul,
  validHaul,
} from './hauling-challenges.mjs';

export function createHaulingRecords({ read, write, now = Date.now }) {
  const key = (mode, sequence) => `one-more-${mode}-challenges-v${sequence}`;
  const hydrate = (mode, sequence = SEQUENCE_VERSION) => {
    try {
      const value = read(key(mode, sequence));
      if (
        value?.version === 1 &&
        value.rule === CHALLENGE_VERSION &&
        value.sequence === sequence &&
        Array.isArray(value.entries)
      )
        return value.entries;
    } catch {}
    return null;
  };
  const readDaily = (sequence = DAILY_RECORD_VERSION) =>
    hydrate('daily', sequence)
      ?.filter(
        (record) =>
          /^\d{4}-\d{2}-\d{2}$/.test(record?.date) &&
          Number.isSafeInteger(record.count) &&
          record.count > 0 &&
          validHaul(record.best, sequence) &&
          validHaul(record.latest, sequence) &&
          record.best.score >= record.latest.score,
      )
      .map(({ date, count, best, latest }) => ({
        date,
        count,
        best: settledHaul(best),
        latest: settledHaul(latest),
      }));
  const readFriends = () =>
    hydrate('friend')
      ?.filter(
        (record) =>
          Number.isInteger(record?.seed) &&
          record.seed >= 0 &&
          record.seed <= 0xffffffff &&
          validHaul(record.result) &&
          (!record.opponent || validHaul(record.opponent)),
      )
      .slice(0, 7)
      .map(({ seed, result, opponent }) => ({
        seed,
        result: settledHaul(result),
        opponent: opponent ? settledHaul(opponent) : null,
      }));
  let daily = readDaily() ?? [],
    friends = readFriends() ?? [];
  const previousDaily = Array.from({ length: DAILY_RECORD_VERSION - SEQUENCE_VERSION },
    (_, i) => readDaily(SEQUENCE_VERSION + i) ?? []).flat();
  let dailyUnsaved = false,
    friendUnsaved = false;
  function recent(entries) {
    const time = now();
    const byDate = new Map(entries.map((record) => [record.date, record]));
    return Array.from({ length: 7 }, (_, index) => byDate.get(chinaDate(time, index))).filter(
      Boolean,
    );
  }
  function save(mode, entries) {
    const sequence = mode === 'daily' ? DAILY_RECORD_VERSION : SEQUENCE_VERSION;
    try {
      write(key(mode, sequence), {
        version: 1,
        rule: CHALLENGE_VERSION,
        sequence,
        entries,
      });
      return true;
    } catch {
      return false;
    }
  }
  return {
    today: () => daily.find(({ date }) => date === chinaDate(now())) ?? null,
    dailyHistory: () => recent([...previousDaily, ...daily]),
    friendHistory: () => friends,
    finish(order, settlement) {
      const result = settledHaul(settlement);
      if (order.mode === 'friend') {
        if (!friendUnsaved) friends = readFriends() ?? friends;
        friends = [
          { seed: order.seed, result, opponent: order.opponent ?? null },
          ...friends,
        ].slice(0, 7);
        friendUnsaved = !save('friend', friends);
        return { saved: !friendUnsaved };
      }
      if (!dailyUnsaved) daily = readDaily() ?? daily;
      const history = recent(daily);
      const previous = history.find(({ date }) => date === order.date);
      const newBest = !previous || result.score > previous.best.score;
      const best = newBest ? result : previous.best;
      if (order.date < chinaDate(now(), 6) || order.date > chinaDate(now()))
        return { best, newBest, saved: false };
      daily = [
        {
          date: order.date,
          count: Math.min(Number.MAX_SAFE_INTEGER, (previous?.count ?? 0) + 1),
          best,
          latest: result,
        },
        ...history.filter(({ date }) => date !== order.date),
      ];
      daily = recent(daily);
      dailyUnsaved = !save('daily', daily);
      return { best, newBest, saved: !dailyUnsaved };
    },
  };
}
