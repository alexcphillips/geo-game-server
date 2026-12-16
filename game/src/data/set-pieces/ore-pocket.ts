import type { SetPiece } from "#geo/models";

// A clump of ore in a rock shell.
export default {
    id: "ore-pocket",
    name: "Ore pocket",
    map: `
        ??###??
        ?#ooo#?
        #ooooo#
        ?#ooo#?
        ??###??
    `,
} satisfies SetPiece;
