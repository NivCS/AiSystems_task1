import type { Pagination } from '../validation/common';

/** The envelope shared by every paginated endpoint (ADR-0002). */
export interface Page<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

export const skipOf = ({ page, limit }: Pagination): number => (page - 1) * limit;

export const toPage = <T>(data: T[], total: number, { page, limit }: Pagination): Page<T> => ({
  data,
  page,
  limit,
  total,
});

/** Parses "-field" into a Mongo sort, with `_id` as a tiebreaker so pages never overlap. */
export function toSort(sort: string): Record<string, 1 | -1> {
  const direction = sort.startsWith('-') ? -1 : 1;
  return { [sort.replace(/^-/, '')]: direction, _id: direction };
}
