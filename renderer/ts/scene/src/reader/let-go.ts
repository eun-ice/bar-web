/**
 * Gives the memory behind `bytes` back now. Otherwise it stays until the browser next collects
 * garbage, which can be long after a load. Nothing may read these bytes again, nor others of the
 * same buffer: they are empty afterwards. Where the browser cannot do it, nothing happens.
 */
export function letGo({ buffer }: Uint8Array): void {
  if (buffer instanceof ArrayBuffer && !buffer.detached) buffer.transfer?.(0);
}
