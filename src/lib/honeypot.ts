/**
 * The honeypot field's name. Kept out of the "use client" HoneypotField component: a constant imported on the
 * server from a client module arrives as a client reference, not the string, so the check would never fire.
 */
export const HONEYPOT_FIELD = "hp_url";
