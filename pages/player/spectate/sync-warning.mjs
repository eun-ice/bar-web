// Warns on the page when the game server says we desynced, and offers a player a way out.
// (engine: CGameServer::CheckSync, the majority checksum wins. Text in rts/System/MsgStrings.h)

import { element } from "../../ui/dom.mjs";
import { track } from "../../usage/track.mjs";
import { withoutColours } from "./log-lines.mjs";
import { syncRecord } from "./sync-record.mjs";

// Anchored after the log's time and frame: a chat line carries its sender's label first, so typing
// the words in chat cannot raise the warning. (engine: NETMSG_SYSTEMMSG)
const SYNC_ERROR =
  /^(?:\[[tf]=[^\]]*\]|\s)*Sync error for (.+) in frame (\d+) \(got ([0-9a-f]+), correct is ([0-9a-f]+)\)/;

export function syncErrorOf(line) {
  const found = SYNC_ERROR.exec(withoutColours(line));
  if (!found) return null;
  const [, names, frame, got, correct] = found;
  return { players: names.split(/,\s*/), frame: Number(frame), got, correct };
}

// The lobby writes MyPlayerName, a room by link myplayername.
export function playerNameOf(script) {
  return /^\s*MyPlayerName=([^;]*);/im.exec(script)?.[1]?.trim() ?? null;
}

// Our name in a game handed over (handover.mjs).
export const nameIn = (handover) => handover?.shownName ?? playerNameOf(handover?.script ?? "");

// With our name unknown, any error counts as ours.
export function isOurs(error, name) {
  return name === null || error.players.includes(name);
}

export function warningText(error) {
  return `Out of sync with the game since frame ${error.frame}. What you see here may differ from the other players' game.`;
}

// `leave` is null for a spectator, who stays in the game. `game()`: what the usage event tells
// besides the error (sync-record.mjs).
export function watchSync(body, { name, leave, game = () => ({}) }, trackEvent = track) {
  let shown = null;
  const show = (error) => {
    shown = error;
    trackEvent("sync_error", syncRecord(error, { role: leave ? "play" : "watch", ...game() }));
    console.error(
      `[sync] desync: ${error.players.join(", ")} in frame ${error.frame} (got ${error.got}, correct is ${error.correct})`,
    );
    const actions = leave
      ? [element("button", { type: "button", textContent: "Leave game", onclick: leave })]
      : [];
    body.append(
      element("div", { id: "sync-warning", role: "alert" }, [
        element("p", { textContent: warningText(error) }),
        ...actions,
      ]),
    );
  };
  return {
    async lines(lines) {
      if (shown) return;
      const error = lines.map(syncErrorOf).find((e) => e !== null);
      if (!error) return;
      if (isOurs(error, await name().catch(() => null)) && !shown) show(error);
    },
    error: () => shown,
  };
}

export function nameOfGame(handover) {
  return () => Promise.resolve(nameIn(handover));
}
