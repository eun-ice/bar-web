// What a skirmish's first map (skirmish/setup.mjs FIXED_SETUP), which most games are played on, needs
// no download for: how large its archive is, its entry in the engine's archive cache, and which parts
// of it a game reads until the map shows. A map's archive never changes under its name. Any other
// map comes whole, and the engine reads all of it for its checksum.

const PINNED = {
  fileName: "pinewood_derby_v1",
  size: 25442962,
  // As the engine wrote it into its cache/ArchiveCache22.lua, with the archive's real checksum: the
  // engine and the game's Lua can ask for it.
  checksum:
    "4b62aa26158941ffacba180ac288571c7b11df3e37c0d30fb5f60b5315a85eaf1ad4fb51624fee1790324aba781fa70c99af2dd36f9d2c713d0f7009292d4477",
  archivedata: `{
	author = "[teh]Beherith (mysterme@gmail.com)",
	autoshowmetal = true,
	description = "Cozy 1v1 or 2v2 map by [teh]Beherith",
	extractorradius = 90.000000,
	gravity = 100.000000,
	mapfile = "maps/Pinewood_Derby_V1.smf",
	maphardness = 100.000000,
	maxmetal = 0.690000,
	modtype = 3,
	name = "Pinewood_Derby_V1",
	name_pure = "Pinewood_Derby_V1",
	notdeformable = false,
	shortname = "Pinewood_Derby_V1",
	tidalstrength = 20.000000,
	version = "1",
	voidwater = false,
}`,
  // [from, to] of the archive's bytes, on whole blocks of the engine's read cache (128 KiB).
  // They hold the small files, one ground texture, the heights and metal, the trees and the index.
  parts: [
    [0, 3932160],
    [4063232, 4980736],
    [23855104, 24903680],
    [25427968, 25442962],
  ],
};

export const pinnedMap = ({ fileName }) =>
  fileName.toLowerCase() === PINNED.fileName ? PINNED : null;
