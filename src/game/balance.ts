/** Every tunable number of the game lives here. */

export const TIME = {
  /**
   * Real seconds for one full visual day and night at 1x.
   * This is only the light. A calendar day (5 seconds, from stage 1) would make the sun strobe.
   */
  lightCycleSeconds: 120,
  /** Time of day when the game opens: 0 is midnight, 0.5 is noon. */
  startTimeOfDay: 0.37,
  speeds: [0, 1, 2, 3] as const,
}

export const TRAIN = {
  /** World units per second. */
  maxSpeed: 2.6,
  acceleration: 0.7,
  stationStopSeconds: 4,
  wagons: 5,
  /** Distance between the centres of two wagons. */
  wagonGap: 0.98,
}

export const LAND = {
  seed: 7,
  /** The map covers -halfSize to +halfSize on both axes. */
  halfSize: 88,
  plainHeight: 0.7,
  /** Detailed ground reaches this far from the middle, with small cells. */
  detailRadius: 24,
  detailCell: 0.5,
  farCell: 1.05,
  nearTrees: 1500,
  farTrees: 4200,
}
