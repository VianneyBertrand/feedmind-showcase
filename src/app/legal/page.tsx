import type { Metadata } from 'next';
import Link from 'next/link';

import { SitePage } from '@/components/frame/SitePage';
import { PUBLISHER, HOST, formatAddress } from '@/lib/legal/publisher';

export const metadata: Metadata = {
  title: 'Mentions légales | FeedMind',
  description: "Mentions légales du site FeedMind — éditeur, directeur de la publication et hébergeur.",
  robots: { index: true, follow: true },
};

/**
 * Mentions légales — le strict minimum exigé, et rien de plus.
 *
 * La LCEN impose d'identifier l'éditeur d'un site : nom, forme, adresse,
 * contact, numéro d'immatriculation, directeur de la publication, et les
 * coordonnées de l'hébergeur. Ces informations-là sont obligatoires. Tout le
 * reste qu'on trouve habituellement sur ce genre de page (clauses de propriété
 * intellectuelle, avertissements sur les liens sortants, charte d'utilisation)
 * ne l'est pas, et chaque ligne facultative est une donnée exposée de plus :
 * la page s'arrête donc là où l'obligation s'arrête.
 *
 * Les valeurs viennent de `@/lib/legal/publisher` et doivent correspondre au
 * registre national des entreprises — voir le commentaire de ce fichier.
 */
export default function LegalNoticePage() {
  return (
    <SitePage title="Mentions légales" description="Dernière mise à jour : 26 juillet 2026">
        <div className="space-y-xxl text-soft-foreground text-body-lg">
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">1. Éditeur du site</h2>
            <p>
              Le site{' '}
              <a href="https://feedmind.app" className="underline underline-offset-4">
                feedmind.app
              </a>{' '}
              est édité par :
            </p>
            <p className="mt-xs">
              <strong>
                {PUBLISHER.name} ({PUBLISHER.legalForm})
              </strong>
              <br />
              Entrepreneur individuel
              <br />
              {formatAddress()}
              <br />
              SIREN : {PUBLISHER.siren}
              <br />
              SIRET : {PUBLISHER.siret}
              <br />
              Code APE : {PUBLISHER.ape}
              <br />
              E-mail :{' '}
              <a
                href={`mailto:${PUBLISHER.contactEmail}`}
                className="underline underline-offset-4"
              >
                {PUBLISHER.contactEmail}
              </a>
            </p>
          </section>

          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              2. Directeur de la publication
            </h2>
            <p>{PUBLISHER.name}</p>
          </section>

          <section>
            <h2 className="text-foreground text-title-xl mb-sm">3. Hébergeur</h2>
            <p>
              <strong>{HOST.name}</strong>
              <br />
              {HOST.address}
            </p>
          </section>

          <section>
            <h2 className="text-foreground text-title-xl mb-sm">4. Données personnelles</h2>
            <p>
              Le traitement des données personnelles est décrit dans la{' '}
              <Link href="/privacy" className="underline underline-offset-4">
                politique de confidentialité
              </Link>
              .
            </p>
          </section>
        </div>
    </SitePage>
  );
}
