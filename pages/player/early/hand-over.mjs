// Gives the engine, once it can take it, the start that the player chose while it loaded.
// query: game-data.mjs data.query, LuaUI's answers.

const ASK_MS = 50;
const WAIT_MS = 5000; // the engine's answer to a start placed; then the player places it again
const PLACED = 8; // elmos: the engine may round the spot

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const stands = (answer, [x, z]) =>
  (Array.isArray(answer.starts) ? answer.starts : []).some(
    (start) => start.team === answer.team && Math.hypot(start.x - x, start.z - z) <= PLACED,
  );

// Asks until the answer is `good`; whether it was in time.
async function asked(query, good, { waitMs, pause = sleep }) {
  for (let waited = 0; waited < waitMs; waited += ASK_MS) {
    const answer = await query("startboxes").catch(() => null);
    if (answer && good(answer)) return true;
    await pause(ASK_MS);
  }
  return false;
}

// Whether the engine now has the start at `place` (none: nothing to give).
export async function givePlace(query, place, options = {}) {
  const how = { waitMs: WAIT_MS, ...options };
  if (!place) return true;
  if (!(await asked(query, (answer) => answer.placing === true, how))) return false;
  await query(`place ${Math.round(place[0])} ${Math.round(place[1])}`);
  return asked(query, (answer) => stands(answer, place), how);
}
