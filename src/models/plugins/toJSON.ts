import { Schema } from 'mongoose';

/**
 * Shapes every document for API responses (spec §1): `_id` becomes a string `id`,
 * `__v` is dropped, and any paths listed in `hide` are removed.
 */
export function toJSONPlugin(schema: Schema, options: { hide?: string[] } = {}): void {
  const hide = options.hide ?? [];
  schema.set('toJSON', {
    virtuals: false,
    versionKey: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      if (ret._id !== undefined) {
        ret.id = String(ret._id);
        delete ret._id;
      }
      for (const path of hide) delete ret[path];
      return ret;
    },
  });
}
