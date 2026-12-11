/**
 * Version of the cookie choices. Raise it whenever what a choice covers changes, so visitors are asked again
 * (2: analytics names Microsoft Clarity; 3: analytics and marketing name Google, through Google Tag Manager).
 * Plain module (no "use client"), so the server layout and the cookie banner read the same number.
 */
export const CONSENT_VERSION = 3;
