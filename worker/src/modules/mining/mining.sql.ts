/** The player's cave of a type: its seed, deepest point and chests carried out. Uses the primary key. */
export const FIND_CAVE = `SELECT seed, deepest, unseen_run_id, chests_taken FROM caves WHERE player_id = ? AND cave_id = ?;`;

/** Every cave the player has, for the survey. Uses the primary key. */
export const FIND_CAVES = `SELECT cave_id, deepest, unseen_run_id, chests_taken FROM caves WHERE player_id = ?;`;

/** A Run in this cave ended (left alone too long) with nobody there to see it. */
export const SET_UNSEEN = `UPDATE caves SET unseen_run_id = ?3 WHERE player_id = ?1 AND cave_id = ?2;`;

/** The app has shown that Run's results. Writes nothing unless it was the unseen one. */
export const CLEAR_UNSEEN = `UPDATE caves SET unseen_run_id = NULL WHERE player_id = ?1 AND cave_id = ?2 AND unseen_run_id = ?3;`;

/** Every changed chunk in one of the player's caves, for the survey's regrowth count. Uses the primary key. */
export const FIND_CAVE_CHUNKS = `SELECT changes FROM cave_chunks WHERE player_id = ? AND cave_id = ?;`;

/** A player's first Run in a cave type makes their cave. */
export const INSERT_CAVE = `INSERT INTO caves (player_id, cave_id, seed) VALUES (?, ?, ?);`;

/** A new deepest point. Writes nothing unless it is one. */
export const RAISE_DEEPEST = `UPDATE caves SET deepest = ?3 WHERE player_id = ?1 AND cave_id = ?2 AND deepest < ?3;`;

/** Depth chests carried out: the whole list, as JSON. */
export const SET_CHESTS_TAKEN = `UPDATE caves SET chests_taken = ?3 WHERE player_id = ?1 AND cave_id = ?2;`;

/** What the player changed in one chunk of their cave. Uses the primary key. */
export const FIND_CHUNK = `SELECT changes FROM cave_chunks WHERE player_id = ? AND cave_id = ? AND chunk = ?;`;

export const PUT_CHUNK = `
  INSERT INTO cave_chunks (player_id, cave_id, chunk, changes) VALUES (?1, ?2, ?3, ?4)
  ON CONFLICT (player_id, cave_id, chunk) DO UPDATE SET changes = excluded.changes;
`;

/** A chunk changed back to just as it generates: no row needed. */
export const DELETE_CHUNK = `DELETE FROM cave_chunks WHERE player_id = ? AND cave_id = ? AND chunk = ?;`;

/** What the player knows of one chunk of their cave: a bit per tile, base64. Uses the primary key. */
export const FIND_KNOWLEDGE = `SELECT seen FROM cave_knowledge WHERE player_id = ? AND cave_id = ? AND chunk = ?;`;

export const PUT_KNOWLEDGE = `
  INSERT INTO cave_knowledge (player_id, cave_id, chunk, seen) VALUES (?1, ?2, ?3, ?4)
  ON CONFLICT (player_id, cave_id, chunk) DO UPDATE SET seen = excluded.seen;
`;
