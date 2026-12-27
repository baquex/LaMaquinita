/**
 * Level layouts, top row first. '.' is empty. Codes are defined in bricks.ts.
 * Levels beyond the list cycle through it (difficulty still rises via speed / paddle size).
 * Gaps let the ball slip behind the wall and ricochet.
 */
export const LEVEL_LAYOUTS: readonly (readonly string[])[] = [
  ["oooooooooo", "gggggggggg", "rrrrrrrrrr", "mmmmmmmmmm", "bbbbbbbbbb"],
  ["oooo..oooo", "gggg..gggg", "rrrr..rrrr", "mmmm..mmmm", "bbbb..bbbb", "bbbb..bbbb"],
  [".o.o.o.o.o", "g.g.g.g.g.", ".r.r.r.r.r", "m.m.m.m.m.", ".b.b.b.b.b"],
  ["....oo....", "...gggg...", "..rrrrrr..", ".mmmmmmmm.", "bbbbbbbbbb"],
  ["o.gg..gg.o", "o.rr..rr.o", "o.mm..mm.o", "o.bb..bb.o", "o.bb..bb.o"],
  // From here: armoured (s) and explosive (x) bricks.
  ["ssssssssss", "goooooooog", "rrrrrrrrrr", "mmmmmmmmmm", "bbbbbbbbbb"],
  ["gggxggggxg", "rrrrrrrrrr", "mmxmmmmxmm", "bbbbbbbbbb", "bbbxbbbbxb"],
  ["....ss....", "...oggo...", "..orxxro..", ".ommmmmmo.", "..bbbbbb..", "...bbbb..."],
  ["s.o.g.r.m.", ".b.m.r.g.s", "s.o.g.r.m.", ".b.m.r.g.s", "s.s.s.s.s."],
  ["ssssssssss", "sxooooooxs", "sggggggggs", "srrrrrrrrs", "smmmmmmmms"],
];
