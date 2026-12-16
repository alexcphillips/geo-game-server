/** The player's rift row. Uses the primary key. */
export const FIND_RIFT = `SELECT walk_day, walked_metres, opened_day, skill, latitude, longitude, closes_at FROM rifts WHERE player_id = ?;`;

/** Today's walking (?2 the UTC day, ?3 metres), leaving the opened spot as it is. */
export const SAVE_WALK = `
  INSERT INTO rifts (player_id, walk_day, walked_metres) VALUES (?1, ?2, ?3)
  ON CONFLICT (player_id) DO UPDATE SET walk_day = excluded.walk_day, walked_metres = excluded.walked_metres;
`;

/** Opens today's spot (?2 the UTC day). Only a row with today's walking reaches here. */
export const OPEN_RIFT = `
  UPDATE rifts SET opened_day = ?2, skill = ?3, latitude = ?4, longitude = ?5, closes_at = ?6 WHERE player_id = ?1;
`;
