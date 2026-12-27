const POLL_MS = 5;

// Waits until `condition()`, at most `timeoutMs`; `what` is waited for, for the error's text.
export async function until(condition, what, timeoutMs) {
  const end = performance.now() + timeoutMs;
  while (!condition()) {
    if (performance.now() > end) throw new Error(`${what} took too long`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
