const target = process.env.CONTRACT_TARGET;
if (target !== 'go' && target !== 'rust') {
  throw new Error('CONTRACT_TARGET must be "go" or "rust"');
}

// Defaults match packages/contract-tests/compose.yaml.
export const env = {
  target,
  apiUrl: process.env.API_URL ?? 'http://localhost:8080',
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres',
  jwtSecret: process.env.JWT_SECRET_KEY ?? 'contract-test-secret',
  initialAdminEmail: process.env.INITIAL_ADMIN_EMAIL ?? 'initial-admin@contract.test',
};
