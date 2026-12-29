// The game files and map of the setup on the setup card, fetched before its start is asked for.
//   const ahead = createContentAhead(load);   load(setup, signals) -> Promise of the start's
//     inputs, {whole?}: a Promise that all of them have come, where the start need not wait for it
//     signals.map ends what serves any choice of the map, signals.choice what serves this one alone
//   ahead.bring(setup)   the card's choice now
//   ahead.take(setup)    the start's: what was brought for it, or is on its way
//   ahead.end()          no start needs what is on its way
//   ahead.brought(setup) what is there for it already, or null
// Another map ends the downloads of the last. The same map with other packs (a side of Legion) goes
// on after them, and finds nearly all of it there.

import { bakedSetup } from "../snapshot/baked-setup.mjs";
import { packGroupsFor } from "./start-packs.mjs";

// What of a setup tells its files, and its snapshot (snapshot/baked-setup.mjs).
const keyOf = (setup) => JSON.stringify([packGroupsFor(setup), bakedSetup(setup)]);

export function createContentAhead(load) {
  let current = null; // {map, key, control, choice, inputs, brought: what inputs came to}
  const bring = (setup) => {
    const key = keyOf(setup);
    if (current?.key === key) return;
    const map = setup.map.name;
    current?.choice.abort();
    const choice = new AbortController();
    const last = current?.map === map ? current : null;
    if (!last) current?.control.abort();
    const control = last?.control ?? new AbortController();
    const before = last
      ? last.inputs.then(({ whole }) => whole).catch(() => {})
      : Promise.resolve();
    const inputs = before.then(() => load(setup, { map: control.signal, choice: choice.signal }));
    const mine = { map, key, control, choice, inputs, brought: null };
    inputs.then(
      (answer) => {
        mine.brought = answer;
      },
      () => {}, // told only to whoever takes it
    );
    current = mine;
  };
  const end = () => {
    current?.choice.abort();
    current?.control.abort();
    current = null;
  };
  return {
    bring,
    end,
    brought: (setup) => (current?.key === keyOf(setup) ? current.brought : null),
    take(setup) {
      bring(setup);
      return current.inputs;
    },
  };
}
