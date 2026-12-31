// strips terminal colour codes, ESC [ n m
export const withoutColours = (line) =>
  line.replaceAll(`${String.fromCharCode(27)}[`, "[").replace(/\[\d+m/g, "");
