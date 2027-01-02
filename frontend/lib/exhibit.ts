// The New Year exhibition on /new_year_2027 (backend: internal/exhibit).
export interface ExhibitFile { hash: string; url: string; type: string; w?: number; h?: number }

export interface ExhibitWork {
  id: string
  hall: string
  position: number
  model: string
  tool: string
  note: string
  media: ExhibitFile | null
  preview: ExhibitFile | null
  app_url: string
  cost_usd: number | null
  seconds: number | null
  attempts: number | null
  published: boolean
  likes: number
  liked: boolean
}

export type HallSlug = 'dog' | 'film' | 'duck'
export interface ExhibitHall { slug: HallSlug; prompt: string; source: ExhibitFile | null; works: ExhibitWork[] }
export interface Exhibition { halls: ExhibitHall[] }
