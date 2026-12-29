// What a page draws with, roughly: enough to tell why it is slow, too little to tell a device by. The
// browser's name of the card, which has its model, is never sent.

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|warp/i;

const MAKERS = [
  ["nvidia", /nvidia|geforce|quadro/i],
  ["amd", /\bamd\b|\bati\b|radeon/i],
  ["intel", /intel/i],
  ["qualcomm", /qualcomm|adreno/i],
  ["arm", /\barm\b|mali|immortalis/i],
  ["apple", /apple/i],
  ["samsung", /samsung|xclipse/i],
  ["imagination", /imagination|powervr/i],
];

const FAMILIES = [
  ["rtx", /\brtx\b/i],
  ["gtx", /\bgtx\b/i],
  ["radeon-rx", /radeon[^,]* rx\b/i],
  ["radeon", /radeon/i],
  ["arc", /\barc\b/i],
  ["iris", /\biris\b/i],
  ["uhd", /\buhd\b/i],
  ["hd", /\bhd graphics\b/i],
];

// What stands between the browser and the card.
const LAYERS = [
  ["d3d11", /direct3d11|d3d11/i],
  ["d3d9", /direct3d9|d3d9/i],
  ["metal", /metal/i],
  ["vulkan", /vulkan/i],
  ["opengl", /opengl/i],
];

const nameIn = (names, text) => names.find(([, pattern]) => pattern.test(text))?.[0];

function drawnBy(text, { webgpu }) {
  if (SOFTWARE.test(text) || webgpu?.isFallbackAdapter) return "software";
  return nameIn(MAKERS, text) ? "card" : "unknown";
}

/** The fields of the catalogue's event `graphics`, from createViewer's choice and gpu. */
export function graphicsKind(choice, gpu) {
  const { webgl, webgpu } = gpu;
  const text = [webgl?.vendor, webgl?.renderer, webgpu?.vendor, webgpu?.description].join(" ");
  const by = drawnBy(text, gpu);
  return {
    with: choice.renderer,
    webgpu: choice.webgpu,
    by,
    maker: by === "card" ? nameIn(MAKERS, text) : undefined,
    family: by === "card" ? nameIn(FAMILIES, text) : undefined,
    layer: nameIn(LAYERS, text),
  };
}
