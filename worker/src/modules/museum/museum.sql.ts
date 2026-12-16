export const FIND_MUSEUM_LOG = `SELECT item_id FROM museum_log WHERE player_id = ?;`;

export const COUNT_MUSEUM_LOG = `SELECT count(*) AS count FROM museum_log WHERE player_id = ?;`;

/** Nothing comes back when it's logged already. */
export const INSERT_MUSEUM_LOG = `
  INSERT INTO museum_log (player_id, item_id, logged_at) VALUES (?, ?, ?)
  ON CONFLICT DO NOTHING
  RETURNING item_id;
`;

export const FIND_MUSEUM_ITEMS = `
  SELECT item_id, inventory_id, charges_left, reforge, obtained_at FROM museum_items WHERE player_id = ? ORDER BY displayed_at;
`;

/** Nothing comes back when a piece of that item is on display already. */
export const INSERT_MUSEUM_ITEM = `
  INSERT INTO museum_items (player_id, item_id, inventory_id, charges_left, reforge, obtained_at, displayed_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT DO NOTHING
  RETURNING item_id;
`;

export const TAKE_MUSEUM_ITEM = `
  DELETE FROM museum_items WHERE player_id = ? AND item_id = ?
  RETURNING item_id, inventory_id, charges_left, reforge, obtained_at;
`;
