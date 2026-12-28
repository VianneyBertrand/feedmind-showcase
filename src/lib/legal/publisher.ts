/**
 * The publisher's identity, in one place: the legal notice and the privacy
 * policy read it. These are placeholders in this public copy of the code.
 */
export const PUBLISHER = {
  name: 'Jane Doe',
  legalForm: 'EI',
  siren: '000 000 000',
  siret: '000 000 000 00000',
  ape: '00.00Z',
  address: {
    street: '1 rue Exemple',
    postalCode: '00000',
    city: 'Ville',
    country: 'France',
  },
  contactEmail: 'contact@example.com',
} as const;

/** Hosting company, from vercel.com/legal/privacy-policy. */
export const HOST = {
  name: 'Vercel Inc.',
  address: '440 N Barranca Avenue #4133, Covina, CA 91723, United States',
} as const;

/** The address on one line. */
export function formatAddress(): string {
  const { street, postalCode, city, country } = PUBLISHER.address;
  return `${street}, ${postalCode} ${city}, ${country}`;
}
