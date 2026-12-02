/** Backend message of a failed sign-in, safe to show as is (AUTH-05, D-19). */
export class SignInError extends Error {}

/** Local Google failure carrying an i18n key for the sign-in banner (AUTH-05). */
export class GoogleError extends Error {
  constructor(readonly key: 'googleIdTokenFailed' | 'googleAuthorizationFailed') {
    super(key);
  }
}
