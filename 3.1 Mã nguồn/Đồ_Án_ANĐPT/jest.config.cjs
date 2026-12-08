module.exports = {
  testMatch: ['**/tests/*.test.cjs'],
  testEnvironment: 'node',
  verbose: true,
  modulePathIgnorePatterns: [
    '<rootDir>/apps/user-web/.next/',
    '<rootDir>/apps/admin-web/.next/',
    '<rootDir>/dist/',
  ],
};
