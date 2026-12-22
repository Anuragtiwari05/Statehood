import { CITY, LAND } from './balance'

export const areaKm2 = (radius: number) => Math.PI * (radius * LAND.kmPerUnit) ** 2
/** People that fit in normal buildings. */
export const cityCapacity = (radius: number) => areaKm2(radius) * CITY.peoplePerKm2
