// Baked in at build time: the `import.meta.env.VITE_*` accesses must stay literal.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is required but not set`);
  return value;
}

export const config = {
  apiUrl: required('VITE_API_URL', import.meta.env.VITE_API_URL),
  // Web OAuth client ID: its audience is what the API verifies
  googleClientId: required('VITE_GOOGLE_CLIENT_ID', import.meta.env.VITE_GOOGLE_CLIENT_ID),
};
