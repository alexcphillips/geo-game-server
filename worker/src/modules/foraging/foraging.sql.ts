/** The player's saved tree at a place. Uses the primary key. */
export const FIND_TREE = `SELECT tree, progress, expires_at FROM foraging_trees WHERE player_id = ? AND place_id = ?;`;

/** A newly rolled tree at a place, untouched, replacing whatever was there. */
export const PUT_TREE = `
  INSERT INTO foraging_trees (player_id, place_id, tree, progress, expires_at) VALUES (?1, ?2, ?3, NULL, ?4)
  ON CONFLICT (player_id, place_id) DO UPDATE SET tree = excluded.tree, progress = NULL, expires_at = excluded.expires_at;
`;

/**
 * The tree as a walked-away Run left it. Keeps its expiry; ?5 is the expiry
 * only if the row has gone since (a Run being open keeps it, but saving the
 * work matters more than the timer).
 */
export const SAVE_PROGRESS = `
  INSERT INTO foraging_trees (player_id, place_id, tree, progress, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)
  ON CONFLICT (player_id, place_id) DO UPDATE SET tree = excluded.tree, progress = excluded.progress;
`;

/** The player's trees past their time, at any place. Walks the player's rows by the primary key. */
export const DELETE_EXPIRED_TREES = `DELETE FROM foraging_trees WHERE player_id = ? AND expires_at <= ?;`;
