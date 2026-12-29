// Why a file did not come, by `reason`:
//   network  no answer, or one that broke off: the line may be lost
//   missing  the server says that it has no such file, or not for us (HTTP 4xx)
//   server   the server failed (HTTP 5xx)
//   content  what came is not the file
//   storage  the browser could not write it

export class LoadError extends Error {
  // host: the one it was asked of
  constructor(message, { file, step, attempts, reason, host, cause } = {}) {
    super(message, { cause });
    this.name = "LoadError";
    this.file = file;
    this.step = step;
    this.attempts = attempts;
    this.reason = reason;
    this.host = host;
  }
}

// An address's host alone, as the usage events tell of a file that did not come.
export function hostOf(url, base = globalThis.location?.href) {
  try {
    return new URL(url, base).host;
  } catch {
    return undefined;
  }
}

// One attempt's failure. `retry`: whether another may do better.
export class AttemptError extends Error {
  constructor(message, { reason, step, retry = true, cause } = {}) {
    super(message, { cause });
    this.reason = reason;
    this.step = step;
    this.retry = retry;
  }
}
