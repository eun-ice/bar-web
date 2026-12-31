// The build in an engine manifest's address, /engine/<build>[-<pack>]/manifest.json, without the
// hash of its pack: what the usage statistics call it.
const ENGINE_BUILD = /\/engine\/([a-z0-9][a-z0-9._-]{0,31}?)(?:-[A-Z0-9]{8})?\//;

export const buildOf = (manifestUrl) => ENGINE_BUILD.exec(String(manifestUrl))?.[1];
