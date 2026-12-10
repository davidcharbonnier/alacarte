/// <reference types="vite/client" />

/** Latest `mobile-v*` APK found at build time (vite.landing.ts), null when none was found. */
declare const __MOBILE_RELEASE__: import('./landing/release').MobileRelease | null;
