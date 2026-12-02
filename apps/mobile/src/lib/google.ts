import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { config } from './config';
import { GoogleError } from './sign-in-error';

export type GoogleTokens = { idToken: string; accessToken: string | null };

export function configureGoogle() {
  GoogleSignin.configure({ webClientId: config.googleWebClientId });
}

/** `null` when the user dismisses the Google dialog (not an error). */
export async function signInWithGoogle(): Promise<GoogleTokens | null> {
  try {
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;
    const idToken = response.data.idToken;
    if (!idToken) throw new GoogleError('googleIdTokenFailed');
    const { accessToken } = await GoogleSignin.getTokens().catch(() => {
      throw new GoogleError('googleAuthorizationFailed');
    });
    return { idToken, accessToken: accessToken || null };
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw error;
  }
}

export const signOutOfGoogle = () => GoogleSignin.signOut();
