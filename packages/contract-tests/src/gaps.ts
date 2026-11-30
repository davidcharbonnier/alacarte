/** First gap entry matching `title`: exact, or prefix when the entry ends with `*`. */
export function matchGap(gaps: string[], title: string): string | undefined {
  return gaps.find((g) => (g.endsWith('*') ? title.startsWith(g.slice(0, -1)) : g === title));
}

/** Runs a gap test: it must fail. Passing means the gap is closed, so the run fails until the entry is removed. */
export async function expectGapFailure(fn: () => Promise<void>, hint: string) {
  const failed = await fn().then(
    () => false,
    () => true,
  );
  if (!failed) throw new Error(`now passes on rust: ${hint}`);
}
