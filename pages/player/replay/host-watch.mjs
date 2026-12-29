// Tells when the data host has sent nothing at all since it was first asked: something in the browser
// or the network may hold it up. Its first answer, of any request, ends that for good. A host that
// falls silent later is the line's (line.mjs).
//   const watched = createHostWatch(onSilent);   onSilent(true) after silentMs, onSilent(false) with
//                                                the first answer after that
//   watched(fetchFn)                             fetchFn, whose requests count

const SILENT_MS = 8000; // as long as the line may be silent before it counts as lost (line.mjs)

export function createHostWatch(
  onSilent,
  { silentMs = SILENT_MS, wait = (then, ms) => setTimeout(then, ms) } = {},
) {
  let asked = false;
  let silent = false;
  let came = false;
  const ask = () => {
    if (asked) return;
    asked = true;
    wait(() => {
      if (came) return;
      silent = true;
      onSilent(true);
    }, silentMs);
  };
  const hear = () => {
    if (silent && !came) onSilent(false);
    came = true;
  };
  return (fetchFn) =>
    async (...request) => {
      ask();
      const answer = await fetchFn(...request);
      hear();
      return answer;
    };
}
