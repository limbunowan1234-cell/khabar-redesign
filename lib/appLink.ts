// Where "Get the app" links point.
//
// While the app is not yet public on Google Play, every app link sends
// readers to the tester Google Group (khabartester@googlegroups.com).
// The 14-day closed test finished and production access was applied for
// on 8 Dec 2026. When the app is live in production, set APP_IS_PUBLIC
// to true and every link switches to the Play Store page.

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.khabardarjeeling.app';
export const TESTER_GROUP_URL = 'https://groups.google.com/g/khabartester';
// After joining the group, testers opt in here, then install from Play.
export const TESTER_OPTIN_URL = 'https://play.google.com/apps/testing/com.khabardarjeeling.app';

export const APP_IS_PUBLIC = false;

export function isTesterPeriod(): boolean {
  return !APP_IS_PUBLIC;
}

export function appLink(): string {
  return isTesterPeriod() ? TESTER_GROUP_URL : PLAY_URL;
}
