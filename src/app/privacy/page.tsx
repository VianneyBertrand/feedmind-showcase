import type { Metadata } from 'next';

import { SitePage } from '@/components/frame/SitePage';
import { PUBLISHER } from '@/lib/legal/publisher';

export const metadata: Metadata = {
  title: 'Politique de confidentialité | FeedMind',
  description:
    'Politique de confidentialité de FeedMind -- découverte vidéo et résumés IA.',
  robots: { index: true, follow: true },
};

export default function PrivacyPolicyPage() {
  return (
    <SitePage title="Politique de confidentialité" description="Dernière mise à jour : 27 décembre 2026">
        <div className="space-y-xxl text-soft-foreground text-body-lg">
          {/* 1 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              1. Qui sommes-nous
            </h2>
            <p>
              FeedMind est un service en ligne de découverte vidéo et de
              résumés générés par intelligence artificielle, édité par {PUBLISHER.name},
              micro-entrepreneur domicilié en France.
            </p>
            <p className="mt-xs">
              Le site est accessible à l&apos;adresse{' '}
              <a
                href="https://feedmind.app"
                className="underline underline-offset-4"
              >
                feedmind.app
              </a>{' '}
              et est hébergé par Vercel Inc. (San Francisco, États-Unis).
            </p>
            <p className="mt-xs">
              En tant que responsable de traitement établi en France, FeedMind
              est soumis au Règlement Général sur la Protection des Données
              (RGPD) et à la loi Informatique et Libertés.
            </p>
          </section>

          {/* 2 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              2. Données collectées
            </h2>
            <p className="mb-sm">
              Nous collectons uniquement les données nécessaires au
              fonctionnement du service :
            </p>
            <ul className="list-disc pl-lg space-y-xs">
              <li>
                <strong>Données d&apos;identification</strong> : nom, adresse
                e-mail et photo de profil, fournies via votre compte Google
                (OAuth) ou par lien magique (e-mail uniquement).
              </li>
              <li>
                <strong>Données de paiement</strong> : traitées exclusivement par
                Stripe. FeedMind ne stocke aucun numéro de carte bancaire. Nous
                conservons uniquement l&apos;identifiant client Stripe pour gérer
                votre abonnement.
              </li>
              <li>
                <strong>Préférences vidéo</strong> : créateurs suivis, vidéos
                favorites, tags, statuts de lecture.
              </li>
              <li>
                <strong>Résumés générés par IA</strong> : le contenu des
                résumés produits à partir des transcriptions YouTube.
              </li>
              <li>
                <strong>Données d&apos;utilisation</strong> : nombre de résumés
                générés, actions effectuées (aucun tracking tiers, aucun cookie
                publicitaire).
              </li>
              <li>
                <strong>Préférences de digest</strong> : langue, fréquence et
                heure de réception du récapitulatif quotidien.
              </li>
            </ul>
          </section>

          {/* 3 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              3. Utilisation des données
            </h2>
            <p className="mb-sm">Vos données sont utilisées pour :</p>
            <ul className="list-disc pl-lg space-y-xs">
              <li>
                Créer et gérer votre compte utilisateur.
              </li>
              <li>
                Générer des résumés de vidéos YouTube à l&apos;aide de
                l&apos;intelligence artificielle.
              </li>
              <li>
                Alimenter votre flux de vidéos personnalisé (créateurs suivis).
              </li>
              <li>
                Envoyer le récapitulatif quotidien (Daily Digest) si vous
                l&apos;avez activé.
              </li>
              <li>
                Gérer votre abonnement et la facturation via Stripe.
              </li>
              <li>
                Améliorer le service (statistiques d&apos;utilisation agrégées,
                sans profilage individuel).
              </li>
            </ul>
            <p className="mt-sm">
              <strong>
                FeedMind ne vend aucune donnée personnelle et n&apos;affiche
                aucune publicité.
              </strong>
            </p>
          </section>

          {/* 4 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              4. Sous-traitants et transferts de données
            </h2>
            <p className="mb-sm">
              Pour fournir le service, nous faisons appel aux sous-traitants
              suivants :
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-body border-collapse">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-xs pr-md text-title-sm">Sous-traitant</th>
                    <th className="py-xs pr-md text-title-sm">Finalité</th>
                    <th className="py-xs text-title-sm">Localisation</th>
                  </tr>
                </thead>
                <tbody className="text-foreground">
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Convex</td>
                    <td className="py-xs pr-md">Base de données et backend temps réel</td>
                    <td className="py-xs">États-Unis</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Vercel</td>
                    <td className="py-xs pr-md">Hébergement de l&apos;application</td>
                    <td className="py-xs">États-Unis</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Stripe</td>
                    <td className="py-xs pr-md">Paiements et abonnements</td>
                    <td className="py-xs">États-Unis / Irlande</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Resend</td>
                    <td className="py-xs pr-md">Envoi d&apos;e-mails (digest, liens magiques)</td>
                    <td className="py-xs">États-Unis</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Anthropic (Claude)</td>
                    <td className="py-xs pr-md">Génération de résumés par IA</td>
                    <td className="py-xs">États-Unis</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="py-xs pr-md">Google</td>
                    <td className="py-xs pr-md">Authentification OAuth</td>
                    <td className="py-xs">États-Unis / Irlande</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-sm">
              Ces transferts vers les États-Unis sont encadrés par les clauses
              contractuelles types de la Commission européenne et/ou le
              EU-U.S. Data Privacy Framework, conformément au RGPD.
            </p>
          </section>

          {/* 5 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              5. Cookies
            </h2>
            <p>
              FeedMind utilise uniquement des{' '}
              <strong>cookies strictement nécessaires</strong> au fonctionnement
              du service :
            </p>
            <ul className="list-disc pl-lg space-y-xs mt-sm">
              <li>
                <strong>Cookie de session</strong> : identifie votre session
                après connexion (durée : 30 jours, renouvelé automatiquement).
              </li>
            </ul>
            <p className="mt-sm">
              Aucun cookie publicitaire, analytique ou de tracking tiers
              n&apos;est utilisé. Aucun consentement n&apos;est donc requis pour
              ces cookies fonctionnels (article 82 de la loi Informatique et
              Libertés).
            </p>
          </section>

          {/* 6 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              6. Conservation des données
            </h2>
            <ul className="list-disc pl-lg space-y-xs">
              <li>
                <strong>Compte utilisateur</strong> : conservé tant que le compte
                est actif. Supprimé sur demande ou après suppression du compte.
              </li>
              <li>
                <strong>Résumés des vidéos</strong> : conservés sans limite de
                durée. Ils sont communs à tous les utilisateurs et ne sont liés
                à aucun compte.
              </li>
              <li>
                <strong>Transcriptions en cache</strong> : 30 jours, puis
                supprimées automatiquement.
              </li>
              <li>
                <strong>Résumés favoris</strong> : conservés tant que le compte
                est actif.
              </li>
              <li>
                <strong>Données de paiement</strong> : conservées par Stripe
                conformément à leur propre politique de confidentialité et aux
                obligations légales de conservation.
              </li>
              <li>
                <strong>Logs serveur</strong> : 30 jours maximum (Vercel).
                Aucune donnée sensible n&apos;est consignée dans les logs.
              </li>
            </ul>
          </section>

          {/* 7 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              7. Vos droits (RGPD)
            </h2>
            <p className="mb-sm">
              Conformément au RGPD et à la loi Informatique et Libertés, vous
              disposez des droits suivants :
            </p>
            <ul className="list-disc pl-lg space-y-xs">
              <li>
                <strong>Droit d&apos;accès</strong> : obtenir une copie de vos
                données personnelles.
              </li>
              <li>
                <strong>Droit de rectification</strong> : corriger des données
                inexactes ou incomplètes.
              </li>
              <li>
                <strong>Droit à l&apos;effacement</strong> : demander la
                suppression de vos données (voir section 8).
              </li>
              <li>
                <strong>Droit à la portabilité</strong> : recevoir vos données
                dans un format structuré et lisible.
              </li>
              <li>
                <strong>Droit d&apos;opposition</strong> : vous opposer au
                traitement de vos données pour des motifs légitimes.
              </li>
              <li>
                <strong>Droit à la limitation</strong> : restreindre le
                traitement de vos données dans certains cas.
              </li>
              <li>
                <strong>Retrait du consentement</strong> : pour le digest
                quotidien, vous pouvez vous désabonner à tout moment via le lien
                présent dans chaque e-mail ou dans vos paramètres.
              </li>
            </ul>
            <p className="mt-sm">
              Pour exercer vos droits, contactez-nous à{' '}
              <a
                href={`mailto:${PUBLISHER.contactEmail}`}
                className="underline underline-offset-4"
              >
                {PUBLISHER.contactEmail}
              </a>
              . Nous répondrons dans un délai de 30 jours.
            </p>
            <p className="mt-xs">
              Si vous estimez que vos droits ne sont pas respectés, vous pouvez
              introduire une réclamation auprès de la{' '}
              <a
                href="https://www.cnil.fr"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                CNIL
              </a>{' '}
              (Commission Nationale de l&apos;Informatique et des Libertés).
            </p>
          </section>

          {/* 8 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              8. Suppression de compte
            </h2>
            <p>
              Vous pouvez supprimer votre compte à tout moment depuis la page
              de profil de l&apos;application. La suppression entraîne
              l&apos;effacement irréversible de :
            </p>
            <ul className="list-disc pl-lg space-y-xs mt-sm">
              <li>Votre profil et vos données d&apos;identification.</li>
              <li>Vos créateurs suivis, tags et préférences.</li>
              <li>Vos favoris et votre historique.</li>
              <li>Vos préférences de digest.</li>
            </ul>
            <p className="mt-sm">
              Votre abonnement Stripe sera annulé automatiquement. Stripe
              conserve les données de facturation conformément à ses obligations
              légales.
            </p>
          </section>

          {/* 9 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              9. Contact
            </h2>
            <p>
              Pour toute question relative à la protection de vos données
              personnelles :
            </p>
            <p className="mt-xs">
              <strong>{PUBLISHER.name}</strong>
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

          {/* 10 */}
          <section>
            <h2 className="text-foreground text-title-xl mb-sm">
              10. Modifications
            </h2>
            <p>
              Cette politique de confidentialité peut être mise à jour pour
              refléter des évolutions du service ou de la réglementation. En cas
              de modification substantielle, les utilisateurs seront informés
              par e-mail ou via une notification dans l&apos;application.
            </p>
            <p className="mt-xs">
              La date de dernière mise à jour est indiquée en haut de cette
              page.
            </p>
          </section>
        </div>
    </SitePage>
  );
}
