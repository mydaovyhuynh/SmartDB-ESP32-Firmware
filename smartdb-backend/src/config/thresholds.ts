/** Safety limits in one place. These are starting guesses: tune them against real readings. */
export const LIMITS = {
  temp: { warn: 45, crit: 60 },    // °C, hottest pixel of the thermal camera
  current: { warn: 16, crit: 20 }, // A
};
