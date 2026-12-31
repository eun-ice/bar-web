// What a WebGPU adapter says of itself. Chrome before 127 has no `info` on it.

export function adapterInfo(adapter) {
  const { vendor, architecture, device, description, isFallbackAdapter } = adapter.info ?? {};
  return {
    vendor,
    architecture,
    device,
    description,
    isFallbackAdapter: isFallbackAdapter ?? adapter.isFallbackAdapter ?? null,
  };
}

/** The adapter's maker and family on one line, empty where it does not say. */
export const adapterLabel = ({ vendor, architecture }) =>
  [vendor, architecture].filter(Boolean).join(" ");
