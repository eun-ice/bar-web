// Stand-ins for the textures the engine opens. The headless engine reads some images while the
// game loads (mouse cursors, effect and projectile textures, feature textures, a loading picture)
// and nothing of the simulation depends on their pixels: a replay played with every texture of
// the game replaced by a 1x1 image of its own type keeps every sync checksum to its end. So the
// page answers such an open at once with a stand-in instead of fetching the file.
//
// A stand-in is a 1x1 image (4x4 for DDS) of the file's type, padded with zeros to the file's
// unpacked size: the engine reads a pool file until it has the size the package index gives,
// and reads a file that is not gzip-compressed as it is (zlib's gzread).

const ONE_PIXEL = {
  ".png":
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAAAmJLR0QA/4ePzL8AAAAHdElNRQfqDAMQGBghH3PUAAAACklEQVQI12OoAwAAgAB/zkuMpAAAAABJRU5ErkJggg==",
  ".tga": "AAADAAAAAAAAAAAAAQABAAgAfg==",
  ".bmp": "Qk06AAAAAAAAADYAAAAoAAAAAQAAAAEAAAABABgAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAfn5+AA==",
  ".jpg":
    "/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AJ//Z",
  ".dds":
    "RERTIHwAAAAHEAgABAAAAAQAAAAIAAAAAAAAAAEAAABJTUFHRU1BR0lDSwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAEAAAARFhUMQAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAADe9QhD/////w==",
};
ONE_PIXEL[".jpeg"] = ONE_PIXEL[".jpg"];

const extension = (name) => /\.[^./]*$/.exec(name.toLowerCase())?.[0] ?? "";
const decode = (base64) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

// `head` followed by zeros up to `size`, as far as a mount reads a Blob. The zeros are made for each
// slice: as a Blob they would take the memory of every texture's full size.
function padded(head, size) {
  return {
    size,
    slice(start, end) {
      const part = new Uint8Array(Math.max(0, Math.min(end, size) - start));
      part.set(head.subarray(start, end));
      return new Blob([part]);
    },
  };
}

// The 1x1 image of the type of `name` alone (no padding), or null when there is none.
export function standInImage(name) {
  const image = ONE_PIXEL[extension(name)];
  return image ? decode(image) : null;
}

// The stand-in for the image `name` of unpacked size `size`, or null when there is none (not an
// image type with a stand-in, or smaller than the stand-in itself).
export function standIn(name, size) {
  const head = standInImage(name);
  if (!head) return null;
  return head.length > size ? null : padded(head, size);
}
