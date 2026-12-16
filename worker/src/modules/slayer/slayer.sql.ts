const SLAYER_COLUMNS = `quest_id, kills, tracked, started_at, boss_spawn_id, boss_leaves_at`;

export const FIND_SLAYER = `SELECT ${SLAYER_COLUMNS} FROM player_slayer WHERE player_id = ?;`;

/** One quest at a time, so this replaces one whose boss got away. */
export const INSERT_SLAYER = `
  INSERT OR REPLACE INTO player_slayer (player_id, quest_id, started_at) VALUES (?, ?, ?);
`;

export const SET_KILLS = `UPDATE player_slayer SET kills = ? WHERE player_id = ?;`;

export const SET_BOSS = `UPDATE player_slayer SET boss_spawn_id = ?, boss_leaves_at = ? WHERE player_id = ?;`;

/** Writes only when it changes. */
export const SET_SLAYER_TRACKED = `UPDATE player_slayer SET tracked = ?1 WHERE player_id = ?2 AND tracked <> ?1;`;

export const DELETE_SLAYER = `DELETE FROM player_slayer WHERE player_id = ?;`;
