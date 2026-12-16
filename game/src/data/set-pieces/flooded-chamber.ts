import type { SetPiece } from "#geo/models";

// A hidden chamber sealed in rock, half full of water.
export default {
    id: "flooded-chamber",
    name: "Flooded chamber",
    map: `
        ?#######?
        ##.....##
        #.......#
        #~~~~~~~#
        #~~~~~~~#
        #########
    `,
} satisfies SetPiece;
