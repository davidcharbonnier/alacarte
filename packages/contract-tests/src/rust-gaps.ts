// Contract tests the Rust API does not satisfy yet. Only read when CONTRACT_TARGET=rust.
//
// Key = suite name (first arg of `suite()`), value = test titles. An entry ending in `*` is a
// prefix match (`'*'` = the whole suite; `'PUT /api/rating/:id*'` = every test of one route).
//
// A listed test must still fail on Rust: if it passes, the run fails until the entry is removed.
// An entry that matches no test also fails the run. Phase 3 PRs delete the entries they fix.
export const rustGaps: Record<string, string[]> = {
  health: ['CORS*'],
  auth: ['*'],
  user: ['*'],
  'admin-users': ['*'],
  rating: ['*'],
  schema: ['*'],
  item: ['*'],
  'item-admin': ['*'],
  image: ['*'],
};
