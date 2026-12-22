/** One shared palette for the whole world. */
export const C = {
  grass: '#8ab55c',
  grassLight: '#adc96e',
  grassDry: '#c9c27a',
  forestFloor: '#6a9b54',
  wheat: '#e2c04f',
  crop: '#9fc25c',
  soil: '#b98d59',
  sand: '#ecd7a0',
  seabed: '#c9b987',
  rock: '#928c86',
  rockDark: '#746f70',
  snow: '#f6f9fb',

  seaShallow: '#5fcfc4',
  sea: '#2595b0',
  seaDeep: '#14607f',

  pine: '#3f7d4b',
  leaf: '#6da33f',
  trunk: '#7a5638',

  asphalt: '#5d6470',
  pavement: '#cfc8b8',
  road: '#8a857d',
  concrete: '#c4bfb4',
  white: '#f7f2e6',
  cream: '#f1e0bd',
  peach: '#eeb287',
  terracotta: '#d2694a',
  brick: '#b8533e',
  coral: '#ea5f45',
  gold: '#f2b632',
  teal: '#1f8a8c',
  navy: '#24405e',
  slate: '#6d8297',
  glass: '#8fb8cf',
  steel: '#8b98a5',
  dark: '#343b46',
  lamp: '#ffd27a',
}

export const WALLS = [C.white, C.cream, C.peach, '#e3cdb0', '#dfe3e2', '#c9d6da', '#e8c49c']
export const TOWERS = [C.glass, '#a9c4d2', '#dbe2e4', C.cream, C.slate, '#c9d6da']
export const ROOFS = [C.terracotta, C.brick, '#c97f4c', '#9c5a48', C.teal]
export const CARGO = [C.coral, C.gold, C.teal, C.white, '#3f77b5', C.terracotta]

/** Same order as COUNTRIES. */
export const COUNTRY_COLORS = ['#f2a93b', '#c2473f', '#8a63c4', '#3f8fd2', '#2fa27f']
