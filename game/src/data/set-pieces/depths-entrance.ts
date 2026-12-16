import type { SetPiece } from "#geo/models";

// The way in: an old ladder down through a chamber, with a little ore in its walls to start on.
export default {
    id: "depths-entrance",
    name: "Depths entrance",
    map: `
        ???##@##???
        ??##.H.##??
        ?##..H..##?
        ?#...H...o?
        ?o...H...#?
        ?#...H...#?
        ?####H####?
        ????#H#????
    `,
    mirror: false,
} satisfies SetPiece;
