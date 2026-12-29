// Runs before every test file. Fixed dummy values: tests never read `.env` or reach Atlas.
process.env.MONGODB_URI = 'mongodb://unused.invalid';
process.env.MONGODB_DB_NAME = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
process.env.JWT_EXPIRES_IN = '1h';
process.env.ANALYZER = 'rules';
