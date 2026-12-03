/** Shapes of the files written by pipeline/export.py. Points are [x, y] in picture pixels. */

export type Point = [number, number];
export type Line = Point[];

export type TransectKind = 'natural' | 'artificial' | 'uncertain' | 'fixed' | 'no_data';
export type Scenario = 'slow' | 'trend' | 'fast';

export interface Transect {
  id: number;
  kind: TransectKind;
  a: Point;
  b: Point;
  /** Metres per year, positive = the sea moved away. */
  rate: number | null;
  se: number | null;
  /** Metres moved 1995 → newest. */
  net: number | null;
  /** Metres the shore moves for each metre the sea drops. */
  mPerM: number | null;
  forecast: Partial<Record<Scenario, number>>;
  positions: Record<string, number | null>;
}

export interface AreaStats {
  area: string;
  transects: number;
  natural: number;
  artificial: number;
  uncertain: number;
  fixed: number;
  no_data: number;
  period: string;
  rate_median_m_yr: number | null;
  rate_p10_p90: [number, number] | null;
  net_median_m: number | null;
  net_max_m: number | null;
  r2_median: number | null;
  se_median_m_yr: number | null;
  m_per_m_drop_median?: number;
  seabed_slope_median_pct?: number | null;
  level_r2_median?: number;
  forecast_2030_median_m?: Record<Scenario, number>;
  landsat_vs_s2_newest?: { median_m: number; mean_abs_m: number; n: number };
}

export interface AreaData {
  key: string;
  bbox: [number, number, number, number];
  image: { width: number; height: number; pixelM: number; years: number[] };
  shorelines: Record<string, Line[]>;
  transects: Transect[];
  forecast: Partial<Record<Scenario, Line[]>>;
  stats: AreaStats;
  /** Land that was sea in `from`, per later period (Landsat, hectares + a PNG layer). */
  uncovered?: { from: number; hectares: Record<string, number> };
}

export interface Levels {
  source: string;
  datum: string;
  /** Mean level per calendar year, metres. */
  yearly: Record<string, number>;
  /** Mean summer level per period (as used by the measurements). */
  epochs: Record<string, number>;
}
