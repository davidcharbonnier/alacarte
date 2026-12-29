import { useEffect, useState } from 'react';
import { SignIn } from '../components/sign-in';
import { Landing, SignInLink } from '../landing/landing';
import { fetchMobileRelease } from '../landing/release';

// The pre-rendered copy (index.html) already ran the star animation: this one only animates when nothing replaced it.
const alreadyAnimated = () =>
  !!document.getElementById('prerender')?.firstElementChild &&
  !document.documentElement.classList.contains('spa');

/** Signed-out `/` and `/fr`. Same markup as the pre-render (src/landing/), with Google's button in the hero. */
export function LandingPage() {
  // GIS buttons are 200 to 400 px wide: stay inside the 16 px gutters of a 320 px screen
  const [animate] = useState(() => !alreadyAnimated());
  // clientWidth, not innerWidth: a desktop scrollbar takes room too
  const width = Math.min(320, document.documentElement.clientWidth - 32);
  // The build-time link goes stale at the next mobile release: ask GitHub again, keep it on failure.
  const [apk, setApk] = useState(__MOBILE_RELEASE__);
  useEffect(() => {
    void fetchMobileRelease().then((latest) => latest && setApk(latest));
  }, []);
  return (
    <Landing
      signIn={<SignIn width={width} fallback={<SignInLink className="w-80 max-w-full" />} />}
      apk={apk}
      animate={animate}
    />
  );
}
