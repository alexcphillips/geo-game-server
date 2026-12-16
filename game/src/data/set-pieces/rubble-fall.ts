import type { SetPiece } from "#geo/models";

// A cavern under a loose ceiling: it comes down once the cave starts moving.
export default {
    id: "rubble-fall",
    name: "Rubble fall",
    map: `
        ??rrrrr??
        ?#rrrrr#?
        #.......#
        #.......#
        ##.....##
    `,
} satisfies SetPiece;
