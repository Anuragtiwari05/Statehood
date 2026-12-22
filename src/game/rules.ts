/** What the government changes for every city. Kept apart, so that growth and money can use it. */
export interface Rules {
  /** Times the normal tax, goods, running costs and speed of building homes. */
  tax: number
  goods: number
  costs: number
  homes: number
  /** Points for living conditions and transport. */
  living: number
  transport: number
  /** Trouble in single cities: share of work that stands still, and points of living conditions lost. */
  local: Map<number, { work: number; living: number }>
}

export const PLAIN: Rules = { tax: 1, goods: 1, costs: 1, homes: 1, living: 0, transport: 0, local: new Map() }
