// The simulation worker's messages to the page. What it fetches while the setup card is still open
// (content-ahead.mjs) is told only once the game is started: the plan, how far each batch of downloads
// is by then and the step, then {ahead: true}. From there on every message goes at once.

// What a later message of the same kind stands for. null: worth nothing later (notes, marks).
function kindOf({ phase, line, silentHost, plan, progress }) {
  if (silentHost !== undefined) return "host";
  if (phase) return "phase";
  if (line) return "line";
  if (progress) return `batch ${progress.batch}`;
  return plan ? Symbol("plan") : null; // each adds to the one before (loading.mjs)
}

export function createOutbox(post, { now }) {
  let held = null; // kind -> {message, signal}, in the order the kinds first came
  const send =
    (signal) =>
    (message, transfer = []) => {
      if (signal?.aborted) return;
      if (!held) return post(message, transfer);
      const kind = kindOf(message);
      if (kind) held.set(kind, { message, signal });
    };
  return {
    post: send(),
    // For work that `signal` ends: nothing of it is told from then on, nor what was held.
    of: send,
    hold() {
      held ??= new Map();
    },
    release() {
      if (!held) return;
      const told = [...held.values()].filter(({ signal }) => !signal?.aborted);
      held = null;
      for (const { message } of told) post(message.phase ? { ...message, at: now() } : message, []);
      post({ ahead: true }, []);
    },
  };
}
