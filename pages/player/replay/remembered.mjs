// What `fn` answered for a key (its first argument, or `keyOf` of all of them), asked for once. An
// answer that fails is forgotten, so that the next to ask tries again.
//   settled   the promise in an answer that is none itself

export function remembered(fn, { keyOf = (first) => first, settled = (answer) => answer } = {}) {
  const kept = new Map();
  return (...args) => {
    const key = keyOf(...args);
    if (!kept.has(key)) {
      const answer = fn(...args);
      kept.set(key, answer);
      settled(answer).catch(() => kept.delete(key));
    }
    return kept.get(key);
  };
}
