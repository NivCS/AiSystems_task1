/** Collation for case-insensitive unique indexes and lookups ("Dune" == "dune"). */
export const CASE_INSENSITIVE = { locale: 'en', strength: 2 } as const;

export const isInteger = {
  validator: (value: number) => Number.isInteger(value),
  message: '{PATH} must be an integer',
};
