// The game files and map of the setup on the setup card, fetched before its start is asked for.
//   const ahead = createContentAhead(load);   load(setup, signal) -> Promise of the start's inputs
//   ahead.bring(setup)   the card's choice now
//   ahead.take(setup)    the start's: what was brought for it, or is on its way
// Another map ends the downloads of the last. The same map with other packs (a side of Legion) goes
// on after them, and finds nearly all of it there.

import { packGroupsFor } from "./start-packs.mjs";

// What of a setup tells its files.
const filesKey = (setup) => JSON.stringify([setup.game, setup.map.name, packGroupsFor(setup)]);

export function createContentAhead(load) {
  let current = null; // {map, key, control, inputs}
  const bring = (setup) => {
    const key = filesKey(setup);
    if (current?.key === key) return;
    const map = setup.map.name;
    const last = current?.map === map ? current : null;
    if (!last) current?.control.abort();
    const control = last?.control ?? new AbortController();
    const before = last ? last.inputs.catch(() => {}) : Promise.resolve();
    const inputs = before.then(() => load(setup, control.signal));
    inputs.catch(() => {}); // told only to whoever takes it
    current = { map, key, control, inputs };
  };
  return {
    bring,
    take(setup) {
      bring(setup);
      return current.inputs;
    },
  };
}
