import { useState } from 'react';
import { SignIn } from '../components/sign-in';
import { Landing, SignInLink } from '../landing/landing';
import { setLanguage } from '../lib/i18n';

// The pre-rendered copy (index.html) already ran the star animation: this one only animates when nothing replaced it.
const alreadyAnimated = () =>
  !!document.getElementById('prerender')?.firstElementChild &&
  !document.documentElement.classList.contains('spa');

/** Signed-out `/`. Same markup as the pre-render (src/landing/), with Google's button in the hero. */
export function LandingPage() {
  // GIS buttons are 200 to 400 px wide: stay inside the 16 px gutters of a 320 px screen
  const [animate] = useState(() => !alreadyAnimated());
  const width = Math.min(320, window.innerWidth - 32);
  return (
    <Landing
      signIn={<SignIn width={width} fallback={<SignInLink className="w-80 max-w-full" />} />}
      apk={__MOBILE_RELEASE__}
      animate={animate}
      onLanguage={setLanguage}
    />
  );
}
