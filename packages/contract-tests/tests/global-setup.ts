// Wait for the API under test (distroless images have no shell for a container healthcheck).
export default async function setup() {
  const url = `${process.env.API_URL ?? 'http://localhost:8080'}/health`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    if (Date.now() > deadline) throw new Error(`API not healthy at ${url} after 60s`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}
