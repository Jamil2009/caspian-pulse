import type { AreaData, Levels } from './types';

const base = import.meta.env.BASE_URL;

async function json<T>(path: string): Promise<T> {
  const res = await fetch(`${base}data/${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as T;
}

export const loadLevels = (): Promise<Levels> => json<Levels>('levels.json');
export const loadArea = (key: string): Promise<AreaData> => json<AreaData>(`${key}/data.json`);
export const pictureUrl = (key: string, year: number): string => `${base}data/${key}/${year}.webp`;
export const newLandUrl = (key: string, year: number): string =>
  `${base}data/${key}/new-land-${year}.png`;
