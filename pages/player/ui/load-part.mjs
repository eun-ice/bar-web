// A part of the page loaded when first needed, asked for once more when it does not come. Where the
// part's own import was what failed, Safari keeps the failure for as long as the page is open, so
// only a reload helps, which the card offers. A host keeps only its current version's files, so a
// page opened before a deploy can find the part gone: that is "updated", never a misleading failure.

import { askAnew, failedFiles, PAUSES_MS, pause } from "../../ui/ask-anew.mjs";
import { track } from "../../usage/track.mjs";
import { PageProblem } from "./page-problem.mjs";

function failureKind(answers, { navigator }) {
  if (navigator?.onLine === false) return "offline";
  return answers.includes(404) ? "updated" : "partFailed";
}

async function loadAgain(load, env) {
  const tell = (outcome) => track("file_retry", { what: "part", outcome, tries: 1 });
  await pause(PAUSES_MS[0], env);
  const answers = await askAnew(failedFiles(env), env);
  try {
    const part = await load();
    tell("recovered");
    return part;
  } catch (cause) {
    tell("gave_up");
    throw new PageProblem(failureKind(answers, env), { cause });
  }
}

export async function loadPart(load, env = globalThis) {
  try {
    return await load();
  } catch {
    return loadAgain(load, env);
  }
}
