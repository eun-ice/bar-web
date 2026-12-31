// What the usage event `sync_error` tells of a game of ours that went out of sync: the engine, the
// game, both checksums and the engine's last log lines, without chat and without anyone's name.

import { buildOf } from "../../shared/engine-name.mjs";
import { logTail } from "../../usage/error-detail.mjs";
import { chatLineOf } from "../ui/engine-chat.mjs";
import { withoutColours } from "./log-lines.mjs";

const PER_SECOND = 30;
const NAME_LENGTH = 100; // the endpoint refuses a text over 120 characters

const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

// Longest first, so that no name is cut by another inside it.
function withoutNames(text, names) {
  const known = names.filter(Boolean).sort((a, b) => b.length - a.length);
  if (known.length === 0) return text;
  const anyName = new RegExp(`(?<!\\w)(?:${known.map(escaped).join("|")})(?!\\w)`, "g");
  return text.replace(anyName, "(player)");
}

export function logWithoutPeople(lines, names) {
  const people = new Set(names);
  return lines
    .filter((line) => chatLineOf(line, people) === null)
    .map(withoutColours)
    .slice(-20)
    .map((line) => withoutNames(line, names));
}

const short = (text) => (typeof text === "string" ? text.slice(0, NAME_LENGTH) : undefined);

/** `game`: {role: "watch" | "play", arch, manifest, battle: {game, map}, log: lines, names}. */
export function syncRecord(error, { role, arch, manifest, battle, log = [], names = [] }) {
  const people = [...names, ...error.players];
  return {
    position: Math.round(error.frame / PER_SECOND),
    frame: error.frame,
    got: error.got,
    correct: error.correct,
    role,
    arch,
    build: buildOf(manifest),
    game: short(battle?.game),
    map: short(battle?.map),
    log: logTail(logWithoutPeople(log, people)),
  };
}
