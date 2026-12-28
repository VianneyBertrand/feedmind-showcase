// What the site and Convex agree on about the link that checks an address.
// Apart from the email texts, which the browser does not need.

/** Carries the language of the site: Better Auth has no `metadata` on this email, unlike the login link. */
export const LOCALE_HEADER = "x-feedmind-locale";

/** `?error=` when the link is opened without being signed in, on `/login`. */
export const CONFIRM_SIGNED_OUT = "confirm-signed-out";
/** `?error=` when it is opened from another account, on `/`. */
export const CONFIRM_OTHER_ACCOUNT = "confirm-other-account";
