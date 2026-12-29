// Watches the page's own files, from before the first of them is asked for. The script the page
// cannot start without (marked data-entry): the page loads again by itself, at most twice, then a
// card offers it. A stylesheet is asked for again on its own, and the page goes on without it.
// Every built page carries this script itself (data-inline), as its files may be what is missing.

import { browserStorage } from "../shared/storage.mjs";
import { toldTries } from "../usage/file-tries.mjs";
import { tellAlone } from "../usage/lone-event.mjs";
import { askAnew, failedFiles, PAUSES_MS, pause } from "./ask-anew.mjs";
import { PAGE_FAILED, RETRY } from "./page-failed.mjs";
import { showProblem } from "./problem.mjs";

const TRYING = "Trying again";

const isEntry = (target) => target.dataset?.entry !== undefined;
const isStyle = (target) => target.rel === "stylesheet";
const styleTries = (link) => Number(link.dataset.tries ?? 0);

function showCard({ document }, retry) {
  document.documentElement.style.colorScheme = "dark"; // as ui.css has it, which may be missing
  const status = document.getElementById("status");
  if (status) status.textContent = "";
  const actions = [{ label: RETRY, run: ({ currentTarget }) => retry(currentTarget) }];
  showProblem(document.body, { ...PAGE_FAILED, actions }, { over: true });
}

export class PageFiles {
  constructor(env = globalThis, { card = showCard } = {}) {
    this.env = env;
    this.card = card;
  }

  watch() {
    const { document } = this.env;
    // an element's load event is not heard further up than the document
    document.addEventListener("error", ({ target }) => this.failed(target), true);
    document.addEventListener("load", ({ target }) => this.loaded(target), true);
  }

  // Counted in the history entry: a reload keeps it, and another visit starts at none.
  get tries() {
    return this.env.history.state?.fileTries ?? 0;
  }

  set tries(fileTries) {
    const { history } = this.env;
    history.replaceState({ ...history.state, fileTries }, "");
  }

  async failed(target) {
    if (isEntry(target)) await this.pageAgain();
    else if (isStyle(target)) await this.styleAgain(target);
  }

  loaded(target) {
    if (isStyle(target) && styleTries(target) > 0)
      this.tell("style", "recovered", styleTries(target));
    if (!isEntry(target) || this.tries === 0) return;
    this.tell("script", "recovered", this.tries);
    this.tries = 0;
  }

  async pageAgain() {
    const wait = PAUSES_MS[this.tries];
    if (wait === undefined) this.giveUp();
    else if (!(await this.loadPage(wait))) await this.pageAgain();
  }

  // False where the site does not answer: the browser's own error page would take this one's place.
  async loadPage(wait) {
    const { env } = this;
    this.tries++;
    await pause(wait, env);
    const [answer] = await askAnew([env.location.href], env);
    if (answer !== 200) return false;
    await askAnew(failedFiles(env), env);
    env.location.reload();
    return true;
  }

  giveUp() {
    const { env, tries } = this;
    const event = { name: "file_retry", what: "script", outcome: "gave_up", tries };
    tellAlone(env, browserStorage(env), event);
    this.card(env, (button) => this.tryNow(button));
  }

  async tryNow(button) {
    button.disabled = true;
    button.textContent = TRYING;
    if (await this.loadPage(PAUSES_MS[0])) return;
    button.disabled = false;
    button.textContent = RETRY;
  }

  async styleAgain(link) {
    const tries = styleTries(link);
    const wait = PAUSES_MS[tries];
    if (wait === undefined) return this.tell("style", "gave_up", tries);
    await pause(wait, this.env);
    await askAnew([link.href], this.env);
    const next = link.cloneNode();
    next.dataset.tries = tries + 1;
    link.replaceWith(next); // in its place: the order of the styles counts
  }

  tell(what, outcome, tries) {
    toldTries(this.env).push({ what, outcome, tries });
  }
}
