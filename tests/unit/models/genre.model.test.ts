import { Genre } from '../../../src/models';

describe('Genre model', () => {
  it('accepts a valid name and normalizes it to trimmed lowercase', () => {
    const genre = new Genre({ name: '  Sci-Fi ' });
    expect(genre.validateSync()).toBeUndefined();
    expect(genre.name).toBe('sci-fi');
  });

  it('allows spaces, digits and hyphens', () => {
    expect(new Genre({ name: 'film noir 2' }).validateSync()).toBeUndefined();
  });

  it('requires a name', () => {
    const err = new Genre({}).validateSync();
    expect(err?.errors.name).toBeDefined();
  });

  it('rejects a blank name', () => {
    const err = new Genre({ name: '   ' }).validateSync();
    expect(err?.errors.name).toBeDefined();
  });

  it('rejects a name longer than 30 characters', () => {
    const err = new Genre({ name: 'a'.repeat(31) }).validateSync();
    expect(err?.errors.name).toBeDefined();
  });

  it('rejects characters outside [a-z0-9 -]', () => {
    for (const name of ['sci_fi', 'drama!', 'רומנטי']) {
      const err = new Genre({ name }).validateSync();
      expect(err?.errors.name).toBeDefined();
    }
  });

  it('serializes with id and without _id/__v', () => {
    const json = new Genre({ name: 'drama' }).toJSON() as Record<string, unknown>;
    expect(typeof json.id).toBe('string');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });
});
