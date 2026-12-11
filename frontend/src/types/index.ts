export type EvidenceClass = 'OBSERVED' | 'DERIVED' | 'MODELLED' | 'SYNTHETIC'

export interface Evidence {
  class: EvidenceClass
  source: string
  date?: string | null
  coverage?: string | null
  limitations: string
}

export interface SiteInfo {
  id: string
  module: 'aquatrace' | 'methanemap' | 'mineregen'
  name: string
  lat: number
  lon: number
  synthetic: boolean
  region?: string
}

export type WaterStatus = 'WITHIN' | 'ABOVE_ACCEPTABLE' | 'ABOVE_PERMISSIBLE' | 'NOT_MEASURED'

export interface WellFlag {
  parameter: string
  value: number | null
  acceptable?: number | string
  permissible?: number | string
  status: WaterStatus
}

export interface Well {
  well_id: string
  lat: number
  lon: number
  sample_date: string
  values: Record<string, number | null>
  units: Record<string, string>
  flags: WellFlag[]
  worst_status: WaterStatus
  summary_public: string
}

export interface Intervention {
  id: string
  name: string
  module: string
  site: string
  cost_inr: number
  urgency: number
  impact: number
  confidence: number
  feasibility: number
  basis: string
  score?: number
  reason?: string
}
