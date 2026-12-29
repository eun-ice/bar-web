// Reads one snapshot and ends (snapshot-reader.mjs).
//   {wanted, phone}          in: snapshot/find.mjs snapshotFor's snapshot, and whether this is a phone
//   {came, all}              out, with each piece of the download: what had come before it, in bytes
//   {snapshot} or {failure}  out, last: {memory, state} (snapshot/resume.mjs), or why there is none

import { bringSnapshot } from "../snapshot/find.mjs";
import { errorText } from "./error-text.mjs";

let read = {};
const tell = () => postMessage(read);
// Whoever asked judges the silence, together with the start's other downloads.
const line = { enter: () => () => {}, within: (promise) => promise, heard: tell };
const onRead = (came, all) => {
  read = { came, all };
};

self.onmessage = async ({ data: { wanted, phone } }) => {
  let failure = null;
  const onFailure = (error) => {
    failure = errorText(error);
  };
  const snapshot = await bringSnapshot(wanted, onFailure, { phone, line, onRead });
  tell();
  postMessage(failure === null ? { snapshot } : { failure });
};
