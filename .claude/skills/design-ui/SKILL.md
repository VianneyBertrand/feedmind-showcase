---
name: design-ui
description: Concevoir, améliorer ou juger une interface. À lire avant de créer ou modifier un écran, une page, un composant ou du CSS, et pour un avis (« c'est moderne ? », « ça fait pro ? », « c'est fouilli », « regarde Mobbin »). Contient la vision globale, la recherche de références, l'anti-slop, les états, l'alignement et la typographie.
---

> Version publique : les exemples tirés d'autres projets et les notes personnelles ont été retirés.

# Design d'interface

But : un écran validé au premier coup d'œil, parce que les défauts qu'on voit toujours ont déjà été corrigés.

Projet de client : son design system passe avant tout, goûts compris. Proto fonctionnel : lire aussi `proto`, pour la
logique de l'objet. Texte d'une page qui vend : lire aussi `copywriting`.

## D'abord, choisir l'échelle

| Demande | Ce qu'on fait |
|---|---|
| Un réglage (« trop gros », « décalé ») | changer, une capture avant et après, c'est tout |
| Un écran, nouveau ou qui ne convainc pas | l'ordre de travail ci-dessous |
| Le produit (« fais pro », « refais le design », « vibecodé ») | la vision globale d'abord, puis l'ordre de travail |

Un écran soigné dans un produit incohérent reste un produit vibecodé. C'est l'erreur du 22/12/2026 sur FeedMind : le fil et
l'accueil refaits, onze autres écrans laissés tels quels.

## La vision globale (tout le produit)

1. **Tout capturer** : chaque écran, téléphone et ordinateur, les états compris (vide, erreur, chargement, connecté ou non),
   sur une seule planche. Ce qu'on ne voit pas sur la planche, on ne le refait pas. Un écran blanc sur ordinateur se
   découvre là.
2. **Dire à quoi sert le produit en une phrase**, et quel est son moment principal. Le meilleur écran doit être celui-là,
   pas la page d'accueil.
3. **Choisir le cadre** : une seule structure (navigation, largeur, marges, place du titre) dans laquelle entrent tous les
   écrans. Une page hors du cadre a une raison écrite (connexion, document).
4. **Une règle par composant** : un bouton principal, un champ, une ligne de liste, un en-tête de page, un avatar, un vide.
   Chercher les copies (`grep`) et les remplacer. Un style qui ne sert qu'une fois est un défaut.
5. **Un signe à soi** : une seule idée visuelle, tirée du sujet, présente partout (FeedMind : la barre de temps). Le reste se
   tait autour. Une couleur a un sens, et un seul.
6. **Construire le moment principal pour de vrai**, le montrer, puis étendre à tous les écrans sans en laisser un.
7. **Refaire la planche** et comparer : même marge gauche, même titre, même bouton d'un écran à l'autre ?

Garder ce que le produit sait faire : une refonte ne retire pas une fonction sans le dire.

## L'ordre de travail (un écran)

1. Lire les décisions visuelles du projet (son `CLAUDE.md`, son `DESIGN.md`, sa page d'état).
2. Regarder l'écran actuel en capture, téléphone et ordinateur, et dire en une phrase ce qui ne va pas.
3. Dire ce que l'écran fait faire, ce qui règle l'ambition :
   - **convaincre** (accueil, prix) : une idée forte, de la place, une seule action ;
   - **agir** (réglages, listes, formulaires) : dense, calme, prévisible, aucun effet ;
   - **lire** (résumé, article, mail) : la typographie fait tout, colonne de 60 à 75 signes, rien autour.
4. Partir de références (plus bas), sauf simple réglage.
5. Faire, sur l'aperçu, avec le vrai contenu, le plus long et le plus court.
6. Relire avec la grille, corriger, puis montrer une capture et une recommandation.

Pour un travail visuel, pas de suite de tests entre deux essais : changer, regarder, montrer. Les tests à la fin.

## Ce qui fait « vibecodé »

Le chercher avant tout le monde, sur la capture :

- une petite colonne perdue au milieu d'un grand écran vide ;
- des cartes dans des cartes, un cadre autour de chaque chose ;
- du gris à demi transparent (`/40`, `/60`) à la place d'une couleur de texte choisie ;
- des arrondis, des hauteurs de bouton et des tailles de texte qui changent d'un écran à l'autre ;
- une icône dans un petit carré teinté, une étincelle ou une couronne à côté d'un prix ;
- du texte de 12 ou 13 px pour ce qui compte ;
- un dégradé, un halo, un grain, un flou, une carte qui se soulève au survol ;
- des étiquettes qui n'apprennent rien, des capitales espacées au-dessus d'un titre ;
- tout au centre, parce que rien n'est aligné sur rien ;
- la même fonction à deux endroits, faite deux fois ;
- la palette par défaut de Tailwind, la police par défaut, l'ombre par défaut ;
- un mode sombre dans lequel s'ouvre une fenêtre blanche.

Le design system d'un client passe avant tout. L'anti-slop porte alors sur la mise en page et les textes
de l'interface, pas sur la marque.

## Partir de vraies références (Mobbin)

Le faire sans qu'on le demande quand l'écran est
nouveau, quand il vend quelque chose, ou quand il y a un doute (« c'est moderne ? », « c'est pro ? »). Pas pour un réglage.

1. Partir du constat fait sur **notre** écran. Sans lui, on ramène de jolies images qui ne répondent à rien.
2. Une ou deux recherches ciblées : `search_screens` (un écran), `search_sections` (une section de site),
   `search_flows` (un parcours). Décrire le type d'écran et de produit, pas un style. Limite de 8 à 10 résultats.
3. Regarder les images, pas seulement les titres. Garder deux ou trois références, avec leur lien `mobbin_url`.
4. Dire ce qu'elles ont en commun, ce qu'on prend, et **ce qu'on ne prend pas** parce que ça ne nous ressemble pas.
5. Proposer **une** direction, montrée avec notre vrai contenu. S'inspirer d'une structure, jamais recopier un écran.

Mobbin montre ce que font les autres, pas ce qui vend : ne pas promettre un résultat à partir d'une capture. Si la réponse
contient un `ai_usage_notice` ou une erreur d'accès, la montrer telle quelle.

## Le plancher de qualité

Se mesure, ne se discute pas. Vérifier dans le navigateur :

- **Lisible** : texte courant à 15 px au moins, long texte à 16 ou plus, 12 px minimum pour un détail ; contraste de
  4,5:1 au moins, autour de 9:1 pour du texte à lire.
- **Touchable** : 44 px au téléphone, champs en 16 px (sinon iOS zoome), pas de zone morte entre deux lignes.
- **Tous les états** : vide, un seul élément, beaucoup, texte très long, chargement de la même forme que le contenu, erreur qui
  dit quoi faire. Chaque écran a une suite, jamais un cul-de-sac.
- **Au clavier** : focus visible partout, Échap ferme, l'adresse garde le filtre (le bouton retour marche).
- **Deux langues** : le français est plus long. Regarder les deux, au téléphone.
- **Mouvement** : il explique d'où vient une chose, moins de 300 ms, coupé si « réduire les animations » est actif.
- **Arrondis emboîtés** : le rayon intérieur est plus petit que l'extérieur.

## Relire avant de montrer

Sur la capture, téléphone puis ordinateur, se poser ces questions :

1. Le logo est-il trop gros ? Le texte important trop petit ?
2. Quelque chose est-il hors de l'axe, isolé sur un bord, coupé ?
3. Que peut-on retirer : étiquette, doublon, image qui redit le texte ?
4. Le titre se lit-il d'un coup, même en petit ?
5. Voit-on ce que la personne y gagne et quoi faire ensuite ?
6. Est-ce que ça pourrait être le site de n'importe qui ?
7. Posé à côté des autres écrans, est-ce le même produit ?

Corriger, puis montrer. Si j'ai vu une amélioration hors de la demande, la proposer en une phrase, une seule, sans la faire.

## Alignement

- Dans une pile d'éléments, tous s'alignent sur les mêmes bords gauche et droit de leur conteneur.
- Un seul conteneur parent porte la marge horizontale ; jamais de marges horizontales différentes entre éléments frères.
- Si un enfant a besoin de place (ex. débordement d'un curseur), marge verticale seulement.
- Avant de dire que c'est fini : tracer une ligne verticale le long des bords gauche et droit, chaque élément doit la toucher. Capture zoomée à l'appui.

## Typographie

- Jamais moins de 12 px pour le texte courant et les libellés. Une police à chasse fixe paraît plus petite à taille égale : en tenir compte.
- Police à chasse fixe : pas par défaut (c'est un tic d'IA). Seulement si le proto le justifie (outil de réglage, données techniques), et alors 12 px minimum pour les libellés, 11 px pour le texte secondaire (valeurs de curseur, compteurs).
