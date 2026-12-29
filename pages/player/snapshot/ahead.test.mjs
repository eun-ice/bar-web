import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ANSWER_MS,
  JUDGE_MS,
  LIMIT_MS,
  NOTHING_FOUND,
  RECENT_TURNS,
  restMs,
  snapshotAhead,
} from "./ahead.mjs";

const SIZE = 1000;
const FOUND = { snapshot: "snapshot", refused: false };
const turn = () => new Promise((resolve) => setImmediate(resolve));

// A clock whose waits end as the test moves it on.
function clock() {
  let ms = 0;
  let waits = [];
  return {
    now: () => ms,
    wait: (limit) => new Promise((resolve) => waits.push({ until: ms + limit, resolve })),
    async pass(more) {
      ms += more;
      for (const { until, resolve } of waits) if (until <= ms) resolve();
      waits = waits.filter(({ until }) => until > ms);
      await turn();
    },
  };
}

// A download which the test moves on and settles.
function download(others) {
  const card = new AbortController();
  const answer = Promise.withResolvers();
  const { now, wait, pass } = clock();
  let options = null;
  const bring = (given) => {
    options = given;
    return answer.promise;
  };
  const told = [];
  const tell = (rest) => told.push(rest);
  const ahead = snapshotAhead(bring, card.signal, { others, now, wait, tell });
  return {
    ahead,
    card,
    answer,
    pass,
    read: (share) => options.onRead(share * SIZE, SIZE),
    ended: () => options.signal.aborted,
    told,
  };
}

// One of which `share` has come in `ms`, as the start is pressed.
async function under(share, ms) {
  const d = download();
  await turn();
  d.read(0.001);
  await d.pass(ms);
  d.read(share);
  const taken = d.ahead.taken();
  await turn();
  return { ...d, taken };
}

test("the rest is reckoned by the pace so far", () => {
  assert.equal(restMs(25, 75, 9000), 3000);
  assert.equal(restMs(0, 0, 9000), 0);
  assert.equal(restMs(100, 0, 9000), Number.POSITIVE_INFINITY);
});

test("a snapshot that is there is taken at once", async () => {
  const { ahead, answer, ended } = download();
  answer.resolve(FOUND);
  await turn();
  assert.equal(await ahead.taken(), FOUND);
  assert.equal(ended(), false);
});

test("a long rest is not waited for, and the download ends", async () => {
  const { taken, ended } = await under(0.5, LIMIT_MS + 1000);
  assert.deepEqual(await taken, { ...NOTHING_FOUND, lost: "too-far" });
  assert.equal(ended(), true);
});

test("a shorter one is waited for", async () => {
  const { taken, answer, ended } = await under(0.5, LIMIT_MS - 100);
  assert.equal(ended(), false);
  answer.resolve(FOUND);
  assert.equal(await taken, FOUND);
});

// The rest told in seconds, of one of which a tenth came in JUDGE_MS.
async function restBeside(others) {
  const { ahead, read, pass, told } = download({ came: () => 0, program: () => 0, ...others });
  ahead.taken();
  await turn();
  read(0.001);
  read(0.1);
  await pass(JUDGE_MS);
  return Math.round(told[0] / 1000);
}

test("what other files took of the line counts for its pace", async () => {
  let came = 5000; // before the snapshot's first byte: of no matter
  const more = () => {
    came += 50;
    return came;
  };
  assert.equal(await restBeside(), 9);
  assert.equal(await restBeside({ came: more }), 6);
});

test("the program counts too, and comes as fast as the snapshot", async () => {
  assert.equal(await restBeside({ program: () => 50 }), 6); // all of it came
  assert.equal(await restBeside({ program: () => 300 }), 6); // 100 of it came
});

test("the time before the first byte does not count for the pace", async () => {
  const { ahead, pass, read, answer } = download();
  await pass(60_000);
  read(0.001);
  await pass(2000);
  read(0.5);
  const taken = ahead.taken();
  await turn();
  answer.resolve(FOUND);
  assert.equal(await taken, FOUND);
});

test("a download that has just begun is judged after a moment", async () => {
  const { ahead, pass, read, ended } = download();
  await turn();
  read(0.001);
  const taken = ahead.taken();
  await pass(JUDGE_MS - 1);
  assert.equal(ended(), false);
  read(0.02);
  await pass(1);
  assert.equal((await taken).lost, "too-far");
});

test("one that does not answer is not waited for", async () => {
  const { ahead, pass, ended } = download();
  const taken = ahead.taken();
  await turn();
  await pass(ANSWER_MS);
  assert.equal((await taken).lost, "too-far");
  assert.equal(ended(), true);
});

// A start that waits for a download, with what has come of it at each turn.
async function waiting(shares, turnMs = JUDGE_MS) {
  const { read, pass, ended } = await under(0.5, 5000);
  for (const [turn, share] of shares.entries()) {
    if (ended()) return { gaveUpAfter: turn };
    read(share);
    await pass(turnMs);
  }
  return { gaveUpAfter: ended() ? shares.length : null };
}

test("a download that goes on at its pace is waited for", async () => {
  assert.deepEqual(await waiting([0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92]), { gaveUpAfter: null });
});

test("one that stops is given up", async () => {
  assert.deepEqual(await waiting(Array(12).fill(0.5)), { gaveUpAfter: RECENT_TURNS });
});

test("a start tells that it gave up", async () => {
  const { taken, pass } = await under(0.5, 5000);
  for (let turn = 0; turn < RECENT_TURNS; turn++) await pass(JUDGE_MS);
  assert.deepEqual(await taken, { ...NOTHING_FOUND, lost: "gave-up" });
});

test("one that pauses for two seconds is not", async () => {
  assert.deepEqual(await waiting([0.5, 0.5, 0.6, 0.7, 0.8, 0.9]), { gaveUpAfter: null });
});

test("one that grows slow is given up", async () => {
  assert.deepEqual(await waiting([0.501, 0.502, 0.503, 0.504, 0.505]), {
    gaveUpAfter: RECENT_TURNS,
  });
});

test("a wait has no end while enough comes", async () => {
  const slowly = Array.from({ length: 30 }, (_, turn) => 0.5 + turn / 60);
  assert.deepEqual(await waiting(slowly), { gaveUpAfter: null });
});

test("a page that slept through the download judges nothing by that", async () => {
  assert.deepEqual(await waiting([0.6, 0.6, 0.7, 0.8, 0.9], 60_000), { gaveUpAfter: null });
});

test("a download that fails ends the wait", async () => {
  const { taken, answer } = await under(0.9, 9000);
  answer.reject(new Error("no network"));
  assert.equal(await taken, NOTHING_FOUND);
});

test("another choice on the card ends the download", async () => {
  const { card, ended } = download();
  card.abort();
  assert.equal(ended(), true);
});

test("a load hears whether there is one", async () => {
  const { ahead, answer } = download();
  answer.resolve(FOUND);
  assert.equal(await ahead.settled, FOUND);
});

test("it is whole once a usable one has come", async () => {
  const { ahead, answer } = download();
  assert.equal(ahead.whole(), false);
  answer.resolve(FOUND);
  await turn();
  assert.equal(ahead.whole(), true);
});

test("none found, or one that was refused, is not a whole one", async () => {
  const { ahead, answer } = download();
  answer.resolve({ snapshot: null, refused: true });
  await turn();
  assert.equal(ahead.whole(), false);
});
