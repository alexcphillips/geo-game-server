/** The admin testing switch (every bite a sea creature), honoured only while the player is still an admin. */
export const ALWAYS_SEA_CREATURES = `
  SELECT always_sea_creatures = 1 AND role = 'admin' AS always FROM players WHERE id = ?;
`;

/** The player's farm weather seed, null without a farm: fishing shares the farm's sky. */
export const FARM_WEATHER_SEED = `SELECT json_extract(state, '$.weatherSeed') AS seed FROM farms WHERE player_id = ?;`;
