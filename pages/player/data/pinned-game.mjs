// The game version skirmishes and rooms play. The hosting's content retention reads it too, so
// that the data host keeps this version however many newer ones it holds.
export const PINNED_GAME = "Beyond All Reason test-32334-bd9d324";

// Its package, which the list of all versions names too (rapid.mjs VERSIONS_PATH): a start needs no
// download to know it. It moves with the version above.
const PINNED_PACKAGE = "73e40d09a584c44cf60eacbdf426aa0b";

export const knownPackage = (game) => (game === PINNED_GAME ? PINNED_PACKAGE : null);
