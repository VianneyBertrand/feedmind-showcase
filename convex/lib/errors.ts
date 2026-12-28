/**
 * Error messages the client has to recognise. Shared so that rewording one
 * cannot silently break the check on the other side. Keep free of imports:
 * the browser bundle loads this file.
 */
export const ALREADY_FOLLOWING = "Already following this creator.";
/** Neither in our list nor in the search the page names. */
export const UNKNOWN_CHANNEL = "Unknown channel: search for it again.";

/** A ConvexError, or production would hide which failure it is. */
export const SEARCH_LIMIT = "Daily search limit reached.";
