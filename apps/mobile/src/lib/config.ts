// Inlined by Metro at build time: the `process.env.EXPO_PUBLIC_*` accesses must stay literal.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is required but not set`);
  return value;
}

export const config = {
  apiBaseUrl: required('EXPO_PUBLIC_API_BASE_URL', process.env.EXPO_PUBLIC_API_BASE_URL),
  // Web client ID: the server client ID whose audience the API verifies (Flutter's GOOGLE_CLIENT_ID)
  googleWebClientId: required(
    'EXPO_PUBLIC_GOOGLE_CLIENT_ID',
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
  ),
};
