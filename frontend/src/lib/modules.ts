// One place for module names, colours and limitations.
// Every page reads from here so the wording and colours stay consistent.

export type ModuleKey = 'aquatrace' | 'methanemap' | 'mineregen'

export const MODULES: Record<
  ModuleKey,
  { name: string; path: string; subject: string; color: string; bar: string; text: string; measures: string; limitation: string }
> = {
  aquatrace: {
    name: 'AquaTrace',
    path: '/aquatrace',
    subject: 'Groundwater',
    color: '#5AA9E6',
    bar: 'bg-water',
    text: 'text-water',
    measures: 'Well samples checked against the BIS IS 10500:2012 drinking-water limits.',
    limitation: 'A nearby well result does not certify the water in a particular household.',
  },
  methanemap: {
    name: 'MethaneMap',
    path: '/methanemap',
    subject: 'Landfill methane',
    color: '#EC8B3E',
    bar: 'bg-methane',
    text: 'text-methane',
    measures: 'Daily satellite methane readings over a landfill, flagged when they break from the recent trend.',
    limitation: 'Each satellite pixel covers about 5.5 × 7 km, so a flag points to an area, not a confirmed leak.',
  },
  mineregen: {
    name: 'MineRegen',
    path: '/mineregen',
    subject: 'Mine land',
    color: '#8DC35A',
    bar: 'bg-land',
    text: 'text-land',
    measures: 'Change in vegetation cover (NDVI) inside a mine boundary between two dates, in hectares.',
    limitation: 'Greener land does not prove the soil or groundwater underneath is safe.',
  },
}

/** Find a module by key, accepting any casing the API sends (e.g. "aquatrace"). */
export function moduleName(key: string): string {
  return MODULES[key.toLowerCase() as ModuleKey]?.name ?? key
}

/** "SYNTHETIC" -> "Synthetic" for display. The API values stay upper-case. */
export function evidenceLabel(cls: string): string {
  return cls.charAt(0) + cls.slice(1).toLowerCase()
}
