/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  setupFiles: ['<rootDir>/tests/helpers/env.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
  // Starting and stopping the in-memory MongoDB can exceed the 5s default.
  // Each DB-backed suite starts its own mongod; parallel suites starve small machines.
  maxWorkers: 1,
  testTimeout: 30_000,
  clearMocks: true,
};
