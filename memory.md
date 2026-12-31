# Rivendy Web App - Memory & Status

## Présentation du Projet
Rivendy est une plateforme de marketplace (Mise en relation Acheteurs/Vendeurs) opérant de façon multi-marchés (Comores, Djibouti, etc.), disposant d'une application mobile (Flutter) et d'une version web (Next.js). L'objectif est d'avoir une **parité parfaite** entre les fonctionnalités de l'App mobile et du Site Web.

## Technologies
- **Frontend** : Next.js 16.3.8 (App Router, depuis le 2026-10-08), React 19, Tailwind CSS, Lucide React
- **Backend / BDD** : Supabase (PostgreSQL, Authentification, Storage)
- **Déploiement** : Vercel (Front) & GitHub (Code source)

---

## Dernières Corrections Majeures & Audit (Juin 2026)

Un audit complet a été réalisé pour résoudre les bugs bloquants, les incohérences de logique métier et les problèmes d'affichage géolocalisé :

### 1. Fiabilisation du sélecteur de pays & Élimination des fallbacks codés en dur
- **Correction du Bug de Sélection Géographique** : Les utilisateurs de certaines régions (ex: Comores) étaient systématiquement redirigés vers le marché de Djibouti. Nous avons modifié `country-provider.tsx` et `market-url-sync.tsx` afin de stocker et synchroniser proprement le pays via localStorage, profil Supabase, et paramètres d'URL (`?country=`).
- **Suppression des valeurs "en dur" (Hardcodes)** : Remplacement de toutes les occurrences de `"DJ"` et `"FDJ"` dans les formulaires de checkout, pages de produits, pages vendeurs, et utilitaires de formatage par des variables dynamiques issues du pays sélectionné.

### 2. Résolution des Hook Violations (React Rules)
- **Problème** : 14 composants (dont `orders-view.tsx`, `wallet-view.tsx`, `seller-dashboard.tsx`) retournaient un rendu prématuré (`if (!country) return null;`) avant d'appeler les hooks `useState` et `useEffect`. Cela brisait les règles de cycle de vie de React et provoquait des erreurs au re-rendu.
- **Correction** : Les gardes conditionnelles ont été déplacées après tous les hooks d'état et d'effets de chaque composant, en sécurisant les accès aux propriétés (`country?.id` ou `country?.currency_code`).

### 3. Logique Métier Portefeuille & Statut de Livraison
- **Synchronisation du statut `delivered_confirmed`** : Ce statut (marqué par l'admin via RPC pour valider les codes de livraison à 6 chiffres) était ignoré sur le Web. Il a été ajouté dans le système de types, le filtrage des commandes acheteurs (`orders-view.tsx`), et le dashboard vendeur (`seller-dashboard.tsx`, `seller-sales-view.tsx`).
- **Portefeuille (`wallet-view.tsx`) — corrigé réellement le 2026-08-22** : la version précédente de cette note annonçait une correction absente du code. Depuis le commit `4d1383d` : le compteur « Livrées » lit `status` (`completed`/`delivered`/`delivered_by_rider`/`delivered_confirmed` — même convention que `seller-dashboard`), les commandes annulées sont exclues des gains en attente, et le solde confirmé vient exclusivement de `wallets.balance` (serveur).
- **Sidebar dynamique** : Le solde affiché dans la barre latérale gauche (`left-sidebar.tsx`) a été rendu dynamique en requêtant directement Supabase au lieu d'afficher une valeur hardcodée (`12450`).

### 4. Validation Technique
- Le projet compile avec succès sans aucune erreur TypeScript (`npx tsc --noEmit` validé à 0 erreur).

---

## Fonctionnalités Implémentées (Parité Web/App)

### 1. Expérience Client (Acheteur)
- **Catalogue & Recherche** : 
  - Filtre par sous-catégories (SubcategoryFilter).
  - Onglet de recherche mis à jour avec les mêmes filtres.
- **Sélecteur de Marché** : Intégration du sélecteur de pays/marché en Header Desktop (sauvegardé en `localStorage`).
- **Supermarché (Alimentation)** : Mise en page spécifique `FoodCard` pour la catégorie "Alimentation" et "Restaurant".
- **Code de Livraison** : Modal pour saisir le code de livraison à 6 chiffres (confirmation de réception).
- **Signalement (Report)** : Bouton et modal pour signaler un produit inapproprié ou un vendeur (`product_reports` et `seller_reports`).

### 2. Expérience Vendeur
- **Gestion des Commandes** : Nouvel onglet "Commandes" dans la Garde-Robe (`seller-sales-view.tsx`) avec la possibilité de contacter l'acheteur directement sur WhatsApp.
- **Stories** : Bouton "Story" pour mettre en avant temporairement un produit.
- **Réseaux Sociaux** : Les vendeurs peuvent ajouter leurs liens Facebook, Instagram, et TikTok sur leur profil.
- **Création de Boutique** : Adaptation du formulaire de création pour masquer l'état des produits (Neuf/Occasion) si la catégorie est Restaurant ou Alimentation.
- **Vendeur Certifié** : Ajout du badge vérifié (Check bleu/vert) sur les fiches produits des vendeurs certifiés.
- **Impression Catalogue** : Page dédiée pour imprimer son catalogue de produits avec un QR Code (CSS `@media print`).

### 3. Interface Globale & UI
- **Partage** : Boutons natifs pour partager une boutique ou un produit.
- **Pied de page (LeftSidebar)** : Ajout des liens vers les réseaux sociaux officiels de Rivendy et intégration dynamique du solde.
- **Pages Légales** : CGU et Politique de confidentialité consultables à `/legal`.

---

## Base de données (Supabase)
Les migrations suivantes ont été ajoutées pour synchroniser les schémas Web et Flutter :
- `20260509_rivendy_web_compat.sql` : Patch idempotent pour les statuts (`pending`, `epuise`, `rejected`) et les catégories (`restaurant`, `location`, `mariage`, `personnels`).
- `20260605_product_reports.sql` : Table de signalement des produits.
- `20260606_seller_reports.sql` : Table de signalement des vendeurs.
- `20260606_social_links.sql` : Ajout des colonnes `facebook_url`, `instagram_url`, `tiktok_url` sur la table `profiles`.
- `20260517_admin_verify_delivery_rpc.sql` : Procédure stockée d'authentification par code de livraison.

---

## Stabilisation du 2026-08-22 (mission post-audit)

- **Paiements vendeur par marché** (`lib/utils/mobile-money.ts`, miroir EXACT de
  `rivendy_app/lib/core/utils/mobile_money_data.dart` — modifier les DEUX ensemble) :
  fin des numéros factices de l'abonnement (`+253 77 00 00 0x`) et des numéros
  Djibouti codés en dur du boost. Modals en 4 étapes à parité app ; sans numéro
  configuré pour un marché → parcours espèces/WhatsApp de l'agence locale,
  jamais de fallback Djibouti silencieux.
- **Crédits boost inclus** : carte « Boost inclus » branchée sur les RPC serveur
  `get_boost_credit_status` / `use_boost_credit` (décompte 100 % serveur,
  produit `active` uniquement).
- **Plan D déployé** : lecteur vidéo sur la fiche produit (`product-video-player.tsx`).
- **Migrations** : `supabase/migrations/` de ce dépôt est ARCHIVÉ (voir son
  README) — propriétaire unique : `rivendy_dashboard/supabase/migrations/`.

## Prochaines Étapes Envisagées
1. **Recherche par image** : Actuellement en mode maquette UI sur Flutter, à évaluer pour implémentation via ML ou API externe.
2. **Page Promo exclusive** : Création d'une page enrichie pour les promotions de la plateforme.
3. **Paiement Mobile** : Intégration ou renforcement des API de paiement mobile local (Djibouti, Comores) si nécessaire à l'avenir.
4. **Parité vidéo restante** : badge vidéo sur les cartes produit, stories vidéo dans `story-viewer.tsx`.

## Sécurisation post-audit du 2026-09-08

- **Produits vendeurs** : création normale et création en lot envoyées en
  `pending`. Le marché actif est persisté avant l'insertion ; le prix vendeur
  est positif et Supabase recalcule la commission et le prix affiché.
- **Édition du prix** : passage obligatoire par
  `seller_update_product_price()` ; un échec RPC ne peut plus produire de faux
  message de réussite.
- **Catégories Rivendy** : `alimentation`, `hotel` et `pharmacie` sont retirées
  des formulaires vendeurs via `RIVENDY_MANAGED_CATEGORY_IDS`, avec contrôle de
  non-régression dans `npm run check`.
- **Commentaires** : likes et signalements passent par les RPC dédiées ; l'état
  des likes est relu depuis Supabase, et le client ne modifie plus directement
  les compteurs.
- **Stock nul** : la fiche produit reste accessible en état « Épuisé », sans
  possibilité d'achat, au lieu de renvoyer une 404.
- **Accessibilité/sécurité HTTP** : modal marché avec sémantique dialog et focus
  confiné, formulaires d'authentification nommés, cibles mobiles de 44 px,
  `unsafe-eval` limité au développement.
- **Validation** : `npm run check` réussi le 2026-09-08 — TypeScript et ESLint
  sans erreur, contrôles catégories/sécurité verts ; 33 avertissements non
  bloquants restent à traiter séparément.
- **Backend partagé** : les migrations propriétaires sont dans
  `rivendy_dashboard/supabase/migrations/20260908_product_insert_hardening.sql`
  et `20260908_product_comments_hardening.sql`. Leur exécution en production a
  été confirmée par le propriétaire le 2026-09-08.

## Parité boutique App/Web du 2026-09-09

- **Source de couverture unique** : l'app Flutter et le site lisent et écrivent
  désormais `profiles.store_banner_url`. La colonne historique
  `store_banner_url_web` ne doit plus être utilisée par le code client.
- **Catalogue unique** : les boutiques web lisent `visible_products`, comme
  Flutter, avec le même filtre `seller_id`, le même marché et les règles serveur
  communes pour statuts, suppressions et précommandes. Les produits vendus ou
  épuisés ne sont plus injectés dans la vitrine publique web.
- **Vidéo de couverture** : le site reprend la vidéo prête des vendeurs
  certifiés lorsque ses colonnes sont lisibles publiquement, avec repli sûr sur
  la photo partagée si Supabase les refuse.
- **Catalogue imprimable** : l'URL du QR code est fournie par le serveur afin
  d'éviter le décalage d'hydratation entre `rivendy.com` et l'origine locale.
- **Validation** : `npm run check` réussi (0 erreur, 33 avertissements
  préexistants), boutique réelle contrôlée localement avec réponse HTTP 200.

## Audit en ligne du 2026-10-09 (branche `fix/site-audit-2026-10-09`)

- **Nom d'un pays dans une phrase** : toujours `inMarket(country)`
  (`lib/utils/market-phrase.ts`) — « aux Comores », « en France », « au
  Sénégal ». `à ${country.name}` donnait « à Comores » partout.
- **Titres** : plus de modèle `%s | Rivendy` dans le layout ; chaque page
  écrit « … — Rivendy » elle-même (le modèle doublait la marque).
- **Ton** : vouvoiement, comme l'app (432 « vous » contre 20 « tu »). Pas de
  « feed » : « accueil » ou « catalogue ». Aucun chiffre non sourcé
  (« #1 », « 3× plus vite », « des milliers d'acheteurs »).
- **Marché du lien** : un `?country=` valide est adopté au premier passage
  (plus de fenêtre « Choisissez votre marché » par-dessus) ; sans compte, il
  remplace aussi le marché mémorisé sur l'accueil. Connecté, le profil reste
  maître (il décide aussi du marché de publication).
- **Catégorie inconnue** dans l'URL de l'accueil : 404, comme un marché inconnu.
- **Lien d'article ou de boutique** (même jour, `feat/marche-article-bandeau`) :
  un premier visiteur sans marché adopte celui de l'article (`MarketHint` →
  `suggestMarket`) au lieu de la fenêtre de choix. Un marché déjà connu
  (profil, choix, lien) n'est jamais remplacé.
- **Connecté sur l'accueil d'un autre marché** : bandeau « Vous consultez la
  Côte d'Ivoire — revenir aux Comores » (`MarketMismatchBanner`, `theMarket()`).

## Police des boutons et champs (2026-10-23, branche `fix/boutons-police`)

- La règle hors couche `button, input, select, textarea { font: inherit; }`
  de `app/site.css` est retirée (CLAUDE.md §9) : les classes de taille, de
  graisse et d'interligne des boutons et champs s'appliquent enfin. Le
  `Button` partagé passe ainsi à 14 px gras (`text-sm font-bold`), comme les
  liens habillés par `buttonVariants`, qui le suivaient déjà.
- Garde : sur écran tactile ou étroit (< 768 px), un champ de saisie reste à
  `max(16px, 1em)` — Safari sur iPhone agrandit la page au toucher d'un champ
  plus petit, et les formulaires sont écrits en `text-sm`/`text-xs`.
- Retirée aussi : la règle de Play
  `.rvp-scope :is(button, input, select, textarea) { font: revert-layer; }`
  (mise en page « application »), qui contournait le même défaut dans Play
  seul ; devenue inutile, elle aurait en plus annulé la garde des 16 px dans
  Play.
- En développement seulement (mode strict de React) : un rechargement vide le
  panier, et « Importer plusieurs photos » de la création de boutique n'ajoute
  rien (compteur hors de la mise à jour d'état). La production n'est pas
  touchée. Tester ces parcours sans recharger, ou photo par photo.
- Captures avant/après et liste des écarts :
  `rivendy-docs/docs/boutons-police/`.

## Refonte de Rivendy Musique du 2026-10-22 (branche `feat/musique-refonte`)

- **Couleurs** : jetons `--rvm-*` dans `app/site.css` (ex-`globals.css`, renommée : voir CLAUDE.md §7) (`:root` + bloc
  `@theme inline` → classes `bg-rvm-accent`, `text-rvm-muted`…). Le vert est
  celui de la marque : `--rvm-accent` = `--rv-primary-light` (#00BFA5, lisible
  sur fond sombre), appuyé = `--rv-primary` (#009688). L'or (`rvm-premium`) est
  RÉSERVÉ à la marque Premium. Jamais de code couleur écrit dans un composant
  Musique. Mêmes valeurs dans l'app (`MusiqueColors`). **Thème sombre remplacé
  sur le site le 2026-10-29 par le style « fraîcheur » (plus bas) ; l'app le
  garde jusqu'à son propre lot.**
- **Coque** : remplacée le même jour par la mise en page « application »
  (section suivante) ; l'ancienne barre latérale et `--rvm-top` n'existent plus.
- **Lecteur** : toujours UN `<audio>` (`music-player-provider.tsx`). La position
  vit dans un contexte à part (`useMusicProgress`) : les listes ne se
  redessinent plus 4 fois par seconde. `playAt`, `toggleMute`, volume gardé
  dans le navigateur.
- **Bibliothèque** (`music-library.tsx`, monté dans `providers.tsx`) : favoris
  (vérifiés par lots, `ensureLikes`), playlists du compte, partage, fenêtre
  « Ajouter à une playlist ». Une action faite sans compte (aimer, enregistrer,
  suivre, ranger, écouter) est gardée le temps de la connexion
  (`music-pending.ts`, 30 min) puis reprise sur la page d'origine ; « écouter »
  demande un geste (bouton « Écouter » proposé), le navigateur l'exige.
- **Pannes** : les lectures du catalogue et de la bibliothèque LÈVENT une
  erreur (`must`) → la page dit « Impossible de charger la musique » avec
  « Réessayer », au lieu d'un catalogue vide.
- `/music/search` → redirige vers `/music/explore` (recherche + genres +
  toutes les sorties). Nouvelles pages : `/music/explore`, `/music/artists`.
- Dev local avec une copie dont `node_modules` est une jonction : Turbopack
  refuse (« points out of the filesystem root ») → `next dev --webpack`.
- **Finitions (même jour, branche `feat/musique-finitions`)** : le lecteur
  affiche la durée VÉRIFIÉE du titre tant que le fichier n'est pas chargé
  (`playerDuration`, `ready` dans `useMusicProgress`) — une file reprise après
  rechargement montrait « 0:00 / 0:00 » ; déplacement inactif avant chargement.
  Accueil : `homeShelves` (jamais deux rangées des mêmes sorties), tuiles
  larges jusqu'à 3 sorties (`ReleaseShelf`), titres populaires + artistes en
  2 colonnes (xl), « Écoutés récemment » seulement s'il montre 2 autres
  sorties, « N° 1 du Rivendy Hit » seulement s'il l'est (`heroHitBadge`).
  Fin de page Musique sombre et compacte (`MusicFooter` ; le grand pied de
  page est masqué par `HideInMusic`). Hauteur du lecteur publiée dans
  `--rvm-player-h` (lecteur flottant des autres pages, file d'attente).
- **Mise en page « application » (même jour, branche `feat/musique-app`)**,
  d'après une vidéo de référence du propriétaire :
  - **Une seule coque** : route group `app/(musique)/layout.tsx` → `MusicShell`
    pour `/music/*` ET `/artist/*` (URL inchangées). Deux layouts séparés
    remontaient toute la coque à chaque passage artiste ↔ musique.
  - **Plein écran** : la page ne défile pas (`html` en `overflow:hidden`) ;
    barre du haut (logo → marketplace, accueil, recherche qui pilote
    `/music/explore?q=`), bibliothèque à gauche (`music-library-panel.tsx`),
    panneau central `#rvm-center` (`@container` : les pages se règlent sur SA
    largeur, pas sur la fenêtre), « En cours de lecture » à droite
    (`music-now-playing.tsx`), lecteur en bas (`MusicPlayerBar`). L'en-tête,
    le pied de page et la bannière de la marketplace sont masqués (`HideInMusic`).
  - **Disposition** (`music-layout.tsx`, localStorage `rivendy_music_layout_v1`) :
    largeurs bornées, le centre garde 420 px (`fitPanels`) ; ≥ 1280 px panneau
    droit dans la page, en dessous en tiroir ; < 768 px bibliothèque dans la
    navigation du bas, mini-lecteur au-dessus. PIÈGE : n'enregistrer que sur un
    geste (`patch`) — un effet d'enregistrement au montage réécrivait les
    valeurs par défaut (effets doublés en dev) et rouvrait le panneau droit.
  - **Bibliothèque** : `fetchLibraryOverview` (une passe : favoris, playlists et
    leurs pochettes, albums, artistes suivis, dernières écoutes) → entrées
    (`libraryEntries`) ; tri/filtre/recherche purs dans `music-logic.ts`.
  - **Collections** (`music-collection.tsx`) : en-tête teinté par la pochette
    (`useCoverTint`, vignette lue en canevas — le stockage répond
    `Access-Control-Allow-Origin: *`), sinon vert dérivé de Rivendy ; barre
    compacte au défilement par écouteur `scroll` (un IntersectionObserver rate
    les sauts d'un coup).
  - **Lecteur** : `source` (sélection d'où part la lecture, gardée avec la
    file), aléatoire au lancement, `clearUpcoming` ; une pause pendant un
    chargement arrête la roue.
  - Vérifié avec un banc d'essai LOCAL (sons WAV, bibliothèque simulée,
    retirés avant commit) : vidéo et captures dans
    `rivendy-docs/docs/musique-refonte/mise-en-page-app/`. Avec un vrai compte :
    à essayer par le propriétaire.
- **Lot « Musique web » (2026-10-23, branche `feat/musique-web`)** : la coque
  réglée sur le web réel (visiteurs, connexion lente, petit catalogue, iPhone).
  - **Visiteur** (ou session pas encore lue) : bibliothèque en rail de 72 px,
    mot d'accueil sur l'accueil. Écouter, liker, enregistrer, suivre, ranger :
    une INVITATION sur place (`music-login-invite.tsx`, petit magasin partagé
    car le lecteur est monté au-dessus de la bibliothèque) au lieu du renvoi
    vers /auth/login ; « Se connecter » garde l'action (`music-pending.ts`).
    Pas d'extrait sans compte (décision du propriétaire, 23/10).
  - **Connexion lente** : `prefetch={false}` sur les liens secondaires (pied de
    page, connexion, notifications, profil, marketplace, Rivendy+, Play) — en
    développement Next ne précharge jamais : à contrôler sur un aperçu.
    Pochettes 480 au lieu de 720 (panneau droit, en-tête de sortie) ; couleur
    d'en-tête calculée au repos du navigateur, jamais en économie de données
    ou en 2G (`lightData`), ni la bannière d'artiste du panneau droit.
  - **Petit catalogue** : `usefulRubrics` (raccourci seulement s'il montre plus
    que l'accueil, Clips seulement s'il existe un clip), `shortcutFill` (rangées
    pleines), pas de « Tout voir » qui répète l'accueil.
  - **Écran d'accueil** : `public/musique.webmanifest` (seulement sur /music et
    /artist, via les métadonnées de `app/(musique)/layout.tsx`, s'ouvre sur
    /music) ; Android renvoie vers l'appli (`prefer_related_applications`).
    `MusicInstallHint` : iPhone « Partager → Sur l'écran d'accueil », Android
    l'appli ; jamais dans une appli intégrée ni une fois installée ; « Plus
    tard » = 30 jours (`installHint`). Essai sur un vrai iPhone : propriétaire.
- **Accueil « Monte le son. » (2026-10-28, branche `feat/musique-accueil`)** —
  maquette verte du propriétaire, corrigée puis validée sur un visuel
  (REMPLACÉ le 2026-10-29 par le style « fraîcheur », plus bas) :
  - Haut de page : accroche + filtres de genre (vrais genres seulement, plus
    collés en haut) + bannière À LA UNE (`music-home-hero.tsx`) : la 1re
    sortie de la sélection, sinon la plus récente (`homeSpotlight`, qui la
    retire des rangées suivantes) ; « N° 1 du Rivendy Hit » par `heroHitBadge`.
    Lumières de scène = dégradés CSS (`.rvm-stage`, `.rvm-stage-stacked`,
    `.rvm-vinyl` dans site.css), --hero = teinte de la pochette : aucune image
    de plus que la pochette 480.
  - Rangées : grandes pochettes 2 × 2 / 1 × 4 (`ReleaseCoverGrid`,
    `HOME_GRID` = 4), tuiles larges pour 1-2 sorties ; Hit (rang seul, sans
    en-tête de colonnes : `showHeader={false}`) et « À découvrir »
    (`ArtistFollowCard`, « Suivre ») côte à côte dès `@4xl`.
  - Raccourcis de tête RETIRÉS (`shortcutFill` supprimé) : la bibliothèque
    reste dans son panneau et dans la navigation du bas.
  - Polices de Play pour la Musique : `lib/app-fonts.ts` (Urbanist titres,
    Inter interface) partagé avec `app/play/layout.tsx` ; `font-rvm-display`,
    `font-rvm-body`. Logo vert d'origine dans la barre du haut (plus inversé
    en blanc), « MUSIQUE » visible aussi sur téléphone.
  - Restent hors lot : navigation gauche Découvrir / Rechercher / Hit / Play
    et carte « Espace artiste » (destination à choisir), puis l'app.
- **Lot 2 : navigation et espace artiste (2026-10-29, branche `feat/musique-nav`)**
  - `music-nav.tsx` : `MusicNav` au-dessus de « Ma bibliothèque » (la colonne
    de gauche = deux panneaux), libellés en liste, icônes seules dans le rail
    (visiteur, bibliothèque repliée) ; entrée active par `musicNavActive` ;
    Rivendy Play sort de la Musique (flèche, jamais actif, `prefetch={false}`).
    Le bouton maison de la barre du haut est retiré (« Découvrir » le remplace).
  - Entrée « Espace artiste » : `ArtistSpaceCard` épinglée en bas de la
    bibliothèque (texte court sous 860 px de haut), en ligne en bas de
    /music/library sur téléphone ; `ArtistSpaceIcon` dans les rails. Remplace
    l'ancien lien Play Store « Vous êtes artiste ? ». Même texte pour tous :
    aucune lecture de plus à chaque page.
  - Page `/music/artiste` (`music-artist-space.tsx`), jumelle de
    /play/clips/artiste : état réel du compte (`play_artists`, avec
    `music_enabled` = « clips seulement »), chemin EXACT de l'app (Musique →
    Publier → « Devenir artiste » / « Mon espace artiste » / « Mon profil
    artiste », libellés de `musique_publish_sheet.dart`), « Mes sorties » en
    lecture seule = la lecture de l'app (`artist_id` + `submitted_by` non nul,
    RLS du compte), états et libellés de `studioStateOf` (`releaseState`,
    `RELEASE_STATE_LABEL`). Rien ne se publie sur le site.
- **Style « fraîcheur » (2026-10-29, branche `feat/musique-fraicheur`)** — 2e
  référence du propriétaire (image joyeuse, icônes fraîches, « donner envie de
  danser »), validée sur un visuel (canevas, page « fraiche »). La proposition
  « façon Spotify » du même jour a été ANNULÉE (code gardé hors dépôt, non
  poussé) :
  - **Thème clair** : jetons `--rvm-*` de `app/site.css` retournés (fond
    #F5FAF5, cartes blanches, encre vert profond #063F3B : valeurs du cahier des
    charges du propriétaire). Citron #D6FF36 = remplissage
    seulement (boutons, élément actif) ; écrit sur fond clair, l'accent passe
    par `--rvm-ink-accent` (#0B7A6E) — JAMAIS `text-rvm-accent` sur fond clair
    (1,3:1). Jetons ajoutés : `eq`, `deep`, `deep-2`, `raised-hover`, `field`,
    `sun`, pastels `--rvm-rythme-*`, tuiles `--rvm-genre-*`.
  - **Îlots vert lagon** : la classe `.rvm-deep` RE-DÉFINIT les jetons (texte
    blanc, accent écrit en citron) pour la colonne de gauche, les lecteurs, la
    bannière, la carte et l'en-tête « Espace artiste », la navigation du
    téléphone : un composant s'écrit une fois et prend la couleur du lieu.
  - **Polices** : Nunito (titres, `--font-nunito`) + Inter
    (`musicFontVariables` de `lib/app-fonts.ts`) ; Play garde Urbanist + Inter.
  - **Coque** : barre du haut blanche (logo, « ♫ MUSIQUE », recherche,
    « Installer l'appli », cloche, compte) ; colonne lagon = `MusicNav`
    (Découvrir, Rechercher, Le Hit, Clips → /play/clips) + bibliothèque +
    `ArtistSpaceCard` (photo, effacée sous 900 px de haut) + `AppSwitcher`
    (Market / Musique / Play). Le visiteur a la même colonne ; panneaux
    jointifs (`CHROME = 0`).
  - **Accueil** (`MusicHomeView`) : « Bonjour {prénom} » + soleil ; bannière
    `SelectionHero` (photo de la référence, `public/music/une-danse.webp`, pas
    en économie de données) qui joue la sélection (`fetchTracksOfReleases`) ;
    puces Pour toi + genres, Nouveautés, Ambiances ; 5 nouveautés
    (`HOME_GRID`) ; le Hit (3 titres, `HOME_HIT`) à côté de « À chaque envie,
    son rythme » (les GENRES en cartes pastel : pas encore de playlists
    d'ambiance) ; « Artistes à découvrir ». Supprimés :
    `homeShelves`, `homeSpotlight`, `heroHitBadge`, `recentIsUseful`,
    `ReleaseCoverGrid`, `.rvm-stage`, `.rvm-vinyl`.
  - PIÈGE : une rangée qui défile au doigt avec `-mx-4 px-4` et `snap-start`
    demande `scroll-px-4`, sinon le navigateur cale la 1re carte contre le bord.
  - **Publicité** (`music-ads.ts`) : position EXISTANTE `web_category_banner`,
    `target_category = 'musique'` (texte libre, aucun SQL) ; jamais pour un
    abonné Rivendy+ (`rivendy_entitlements` → `active_until` à venir ; inconnu
    ou erreur = pas d'affiche) ; « Sponsorisé » toujours affiché,
    `rel="sponsored"`. L'onglet « Musique » se choisit au dashboard (branche
    `feat/ads-onglet-musique`).
  - **Une seule grande bannière en haut** (2026-11-03, visuel validé) :
    `homeTop` (music-logic) choisit l'affiche sponsorisée si elle est en ligne,
    sinon `SelectionHero` ; tant que le statut Rivendy+ ou les affiches ne sont
    pas lus, `HomeTopSkeleton` neutre (la bannière verte n'apparaît jamais
    pour être remplacée). Avec l'affiche, `SelectionButton` (« Lancer la
    sélection Rivendy ») ouvre la ligne des puces, JAMAIS sur l'image.
    L'affiche n'est jamais rognée : `aspect-[1600/600] max-h-[21rem]`, image
    en `object-contain`, côtés = la même affiche floutée (même `src` et
    `sizes` → aucun octet de plus). Plus d'affiche sous le Hit ; un filtre
    ne la retire plus. `useMusicPlus().settled` = lecture finie, réussie ou non.
  - Photos de la bannière et de la carte artiste : recadrées de la référence du
    propriétaire (à remplacer par des photos sous licence ou un visuel réglable
    au dashboard). Concerts : demandent une table (SQL + phrase), pas faits.
  - PIÈGE de développement : après un rechargement complet de Fast Refresh, la
    feuille `app/layout.css` peut rester vide dans l'onglet (0 règle, fichier
    servi pourtant bon) → recharger la page avant de conclure.
  - **Conformité au cahier des charges (même jour, branche
    `feat/musique-conformite`)** : couleurs exactes du propriétaire (ci-dessus) ;
    tablette 768-1023 px = navigation compacte (`compactLeft` dans
    `music-layout.tsx` : colonne de gauche à `LIB_MIN`, poignée seulement dès
    `lg`, largeur choisie sur ordinateur gardée) ; sous 18rem de colonne, le titre
    devient « Bibliothèque » (libellé du téléphone) au lieu d'être tronqué.
  - **Régression corrigée** : l'accueil « fraîcheur » avait retiré la rangée
    « Écoutés récemment », SEUL accès à `/music/history`. L'accès vit désormais
    dans la bibliothèque (`HistoryItem`, épinglé après « Titres likés » comme dans
    la référence, en liste, compacte, grille, rail et page du téléphone ; masqué
    pendant un filtre ou une recherche, réservé aux comptes). Avant de retirer une
    section, chercher ce qu'elle était la seule à relier.
  - Vérifié avec un BANC D'ESSAI LOCAL temporaire (compte fictif après montage
    dans `auth-provider`, `fetchStreamGrant` → sons WAV de `public/essai-local/`,
    bibliothèque en mémoire, affiche d'exemple, comptages et suivi de pub coupés :
    RIEN écrit en base ; actif seulement sur localhost:3281 ; retiré avant commit,
    `git checkout` des fichiers + grep « ESSAI LOCAL » vide) : lecture, même
    `<audio>` d'une page à l'autre, ligne du Hit en cours, favoris, playlists
    (création, ajout, page), recherche, filtres, panneau « En cours de lecture »,
    mini-lecteur au-dessus de la navigation du téléphone, lecteur plein écran,
    affiche « Sponsorisé », focus clavier. Un compte réel reste à essayer.
  - **Réglages UX (même jour, branche `feat/musique-reglages`)**, d'après une
    vidéo du propriétaire (portable ≈ 1520 × 740) et sa maquette, visuel validé
    (canevas, page « Réglages ») :
    - Colonne de gauche = la maquette : `MusicNav`, `LibraryLinks` (« Ma
      bibliothèque + », Titres likés / Écoutés récemment / Mes playlists),
      `ArtistSpaceCard` (en ligne sous 860 px de haut, plus jamais masquée),
      `AppSwitcher` Market · Musique · Clips · Play. Largeur fixe (`LIB_WIDTH`
      280, tablette `LIB_MIN` 240), plus de poignée, de rail ni de mode
      « Agrandir » ; fenêtre trop basse : toute la colonne défile. AVANT : la
      bibliothèque complète tenait dans la colonne et n'avait plus que ~30 px.
      La bibliothèque complète (recherche, filtres, tri, 3 vues) = `LibraryPage`
      sur /music/library, ouverte par « Mes playlists ».
    - « En cours de lecture » : fermé par défaut (clé `rivendy_music_layout_v2`,
      la v1 est lue pour la vue et le tri puis effacée) ; dans la page dès
      1600 px seulement, en dessous un tiroir posé sur le panneau central (qui
      garde sa largeur).
    - Messages (`[data-toast-region]` de `features/ui/dialogs.tsx`) posés
      au-dessus du lecteur dans la Musique : règle HORS couche de site.css
      (`html[data-world="music"]`), 84 px ordinateur, 126 px téléphone.
    - Accueil : 4 grandes cartes paysage (`ReleaseWideCard` : pochette entière
      sur fond flouté, jamais rognée) ; rangée incomplète → `FillerCard` (genre
      « La sélection Rivendy » dans sa couleur, puis le Hit), jamais un vide ;
      « Tout voir » toujours vers l'Explorer. Les 5 puces filtrent SUR PLACE
      (« Nouveautés » = les sorties seules, « Ambiances » = les cartes de
      rythme seules). Cartes de rythme = vrais genres + « Nouveautés », phrase
      d'envie (`rythmeTagline`, testée) au lieu d'un nombre de sorties. Hit :
      titre-lien avec chevron, « … » au survol seulement (`TrackList quietMenu`).
    - Pages collection : en-tête `.rvm-collection-header` vert lagon, la
      pochette n'y met qu'une lueur (`--hdr`) ; barre collante `bg-rvm-deep`.
    - Recherche sans boussole ; menu du compte (avatar + flèche : Mon profil,
      Rivendy+, Se déconnecter), comme celui de Play.
    - Lecteur jamais vide : `prepare()` du lecteur (file posée SANS lecture, si
      aucune n'est chargée) depuis l'accueil — 20 derniers titres écoutés
      (« Reprendre l'écoute »), sinon le Hit (« N° 1 du Rivendy Hit »). Une file
      préparée n'est ni gardée dans le navigateur ni montrée par le lecteur
      flottant hors Musique ; un visiteur qui appuie sur lecture reçoit
      l'invitation sans appel au serveur. Le moteur audio n'a pas changé.
    - Vérifié au banc d'essai local (retiré, grep « ESSAI LOCAL » vide) et en
      visiteur : 1520×740, 1440×900, 1680×900 (panneau dans la page), 900×768,
      375×812, 0 requête en échec en visiteur.

  - **Lecteur agrandi « radio-cassette » (même jour, branche
    `feat/musique-cassette`)**, d'après la maquette du propriétaire :
    `features/music/player/cassette-player.tsx` (`CassetteDeck`, `Boombox` en
    SVG, `Cassette` avec la vraie pochette dans l'étiquette, `Reels` dont la
    bande suit la progression, vumètres DÉCORATIFS — aucune analyse du son,
    l'audio n'ouvre pas ses règles CORS) ; `FullPlayer` de `mini-player.tsx`
    recomposé (clair, « Vous écoutez », platine, état « En lecture / En pause /
    Chargement… », titre, favori rond vert profond, gros curseurs
    `.rvm-range-lg`, file d'attente à droite pleine hauteur avec la source en
    bas). Animations dans site.css (`.rvm-deck[data-state]`, `.rvm-reel`,
    `.rvm-vu-bar`, `.rvm-speaker-glow`, `.rvm-wait`, `.rvm-cassette[data-phase]`),
    toutes coupées par `prefers-reduced-motion`. Changement de morceau : sortie
    160 ms + entrée 220 ms (`useCassetteSwap`), jamais empilées, l'affichage
    final = le morceau actif. Téléphone ou écran bas : cassette compacte ;
    paysage bas : cassette à gauche, commandes à droite. « Mode cassette »
    (clé `rivendy_music_cassette_v1`) ramène la grande pochette. PIÈGE
    d'essai : un panneau de navigateur MASQUÉ empêche la page de démarrer
    (React ne s'hydrate pas) → afficher le panneau avant de conclure.

## Refonte « salle de cinéma » de Rivendy Play du 2026-10-22 (branche `feat/play-cinema`)

- **Couleurs** : jetons `--rvp-*` dans `app/site.css` (`:root` + `@theme inline`
  → `bg-rvp-ground`, `text-rvp-accent`…). Fonds vert profond (#061110), blanc
  cassé (#F3F5F2), accent = vert de la marque (`--rv-primary-light`). L'or
  (`rvp-premium`) est RÉSERVÉ à Rivendy+, comme dans la Musique. Mêmes valeurs
  dans l'app (`PlayColors`). Jamais de code couleur écrit dans un composant Play.
- **Coque** : `app/play/layout.tsx` → `PlayShell` (en-tête sombre : logo →
  marketplace, « PLAY » → accueil Play, Accueil · Films · Séries · Clips ·
  Ma liste, recherche, notifications, compte ; onglets défilants sous 1024 px ;
  pied de page Play). L'en-tête et le pied de page BLANCS de la marketplace
  sont masqués sur /play par `HideInPlay` (`components/layout/hide-in-play.tsx`,
  posé dans `app/layout.tsx`). Aucun prix ni lien d'achat dans la coque : les
  pages `/play/short/…` sont ouvertes depuis l'app Android (règle Google Play).
- **Images** : seulement les VRAIES images du titre. `playImage()` /
  `playSrcSet()` (play-logic) redimensionnent par Supabase avec
  `resize=contain` — voir CLAUDE.md §8. Fond paysage (« Image de fond 16:9 »
  du dashboard, `backdrop_url`) → bannière plein cadre ; sinon l'affiche
  ENTIÈRE, nette, sur son ambiance floutée (jamais recadrée en bandeau : la
  bannière montrait le nez de « Mbayé Trambwé »). La vignette vidéo d'un film
  ou d'un épisode n'est jamais prise pour un fond (vidéo signée = jeton).
  `<picture>` + pixel vide : chaque format ne télécharge que son image.
- **Accueil** : `homeRows()` — chaque titre UNE seule fois (les trois mêmes
  titres revenaient sous Top 10, Nouveautés, Films et Séries) ; jusqu'à
  8 titres, une seule rangée « À l'affiche » ; rangée vide = absente ;
  « Continuer à regarder » seulement avec une vraie position (≥ 30 s, pas
  finie), lien direct vers la reprise, bouton « retirer ». Bannière :
  `heroTitles()` (à la une, puis les plus récents, toujours avec une image),
  sélection MANUELLE (indicateurs, flèches, ← →), aucun défilement automatique.
- **Ma liste** : `PlayListProvider` (`play-list.tsx`) lit `play_list` UNE fois
  pour toutes les cartes ; sans compte, l'ajout est gardé 30 min
  (sessionStorage, identifiant + libellé) et fait au retour de la connexion.
  Le bouton « + » d'une carte est À CÔTÉ du lien (jamais dedans) : il ne lance
  ni la fiche ni la lecture.
- **Recherche** : dans le navigateur, sur le catalogue du marché
  (`searchTitles`, miroir de l'app) : titre, genre, artiste, avec ou sans
  accents. L'adresse suit la saisie (`history.replaceState`, sans recharger).
- **Pannes** : `fetchCatalog` et `fetchMyList` LÈVENT une erreur → « Chargement
  impossible » + « Réessayer », jamais un catalogue vide.
- **Animations** : fondus `.rvp-fade-in` / `.rvp-rise-in` SANS `both` ni
  délai — si l'animation ne tourne pas (onglet en arrière-plan, impression,
  robot), le contenu reste visible. Coupées si l'on réduit les animations.
- Non vérifié (pas de compte de test) : ajout réel à Ma liste, reprise après
  connexion, « Continuer à regarder », lecture.

### Affinage du 2026-10-22 (soir)

- **Bannière = une scène** : l'image occupe toute la bannière. Fond paysage →
  plein cadre, sujet à droite, pas d'affiche devant. Sans fond paysage (les
  titres actuels) → extension floutée et assombrie de l'affiche sur les trois
  quarts droits (`mask-image` vers le texte) et l'affiche entière, nette,
  devant. Hauteur `--rvp-hero` = clamp(420px, 100svh − 290px, 620px) : à
  1366 × 768, « À l'affiche » et le haut des cartes sont dans le premier écran.
- **Cartes paysage** : l'image REMPLIT la miniature 16:9 (affiche cadrée sur
  son tiers haut, `object-[50%_30%]`, à défaut d'un vrai visuel paysage),
  titre et métadonnées DESSOUS ; bouton de lecture vert et « + » posés sur
  l'image, hors du lien de la carte. Colonnes d'après le nombre réel de titres
  (`landscapeCols`).
- **Classification** : `ageLabel` strict — « Tout public » seulement pour la
  valeur `tous` enregistrée (défaut de la colonne `age_rating`), rien pour une
  valeur absente ou inconnue.
- **Pied de page Play** resserré ; sur téléphone, le bandeau de l'application
  réserve lui-même sa place sur les pages Play (le pied de page de la
  marketplace garde sa marge : la barre fixe du panier en dépend).
- **Un seul son à la fois** : la bande-annonce d'une fiche
  (`ProductVideoPlayer`) envoie `MEDIA_PLAY_EVENT` `video:<uid>` — elle met
  la musique en pause, et revient à l'image si la musique ou une autre vidéo
  démarre. (La durée du mini-lecteur pour une file restaurée est traitée par
  les finitions Musique du même jour, `playerDuration`.)

## Mise en page « application » de Play du 2026-10-23 (branche `feat/play-application`)

D'après la maquette du propriétaire (capture `rivendy-play-dashboard-20261023.jpg` ; la
maquette en ligne demande une connexion ChatGPT) : une fenêtre vert profond avec menu
latéral, barre du haut, bannière en carte, panneau de droite et catalogue en vignettes.

- **Coque** (`play-shell.tsx`) : menu Découvrir · Films · Séries · Clips, puis Ma liste
  (nombre de titres du compte) · Récents (/play/history) ; barre du haut : rubrique,
  recherche (Ctrl K / ⌘ K), notifications, compte « Mon espace » (raccourcis, marketplace,
  Musique, déconnexion ; Échap referme) ; fenêtre « À propos de Play » (`<dialog>`
  natif). ≥ 1024 px : la fenêtre ne défile pas (`html[data-world=play]` + hauteur
  100vh puis 100dvh, site.css), seul `#rvp-main` défile. Menu en icônes de 1024 à
  1279 px, complet ensuite ; signature « Nos histoires. Votre écran. » seulement si
  la hauteur d'écran ≥ 861 px. < 1024 px : barre compacte, navigation basse à cinq
  destinations, défilement normal ; le bandeau d'application du site se pose
  au-dessus de la navigation basse sur /play.
- **PIÈGE `#rvp-main` doit rester `relative`** : sinon les éléments positionnés des
  pages (textes `sr-only` compris) prenaient la fenêtre pour repère et allongeaient
  le document (≈ 170 px) alors que la page ne défile pas.
- **PIÈGE `button, input, select, textarea { font: inherit }`** (règle globale HORS
  couche de site.css) : elle l'emportait sur toute classe Tailwind de taille ou de
  graisse posée sur un bouton ou un champ (`text-[13px]`, `font-semibold`… : le
  bouton prenait la police de son parent). D'abord neutralisée dans Play seul
  (`.rvp-scope … { font: revert-layer; }`), puis corrigée pour tout le site le
  même jour (section « Police des boutons et champs », CLAUDE.md §9) : la
  neutralisation propre à Play est retirée.
- **Recherche** (`play-search.tsx`) : UNE saisie partagée par la barre du haut et la
  page (téléphone) ; depuis une autre page, la barre ouvre /play/search dès deux
  lettres en gardant le focus ; l'adresse suit par `history.replaceState` (pas
  d'aller-retour serveur qui ferait perdre des lettres tapées entre-temps).
- **Bannière** (`play-hero.tsx`, `SceneCard`, aussi pour les fiches) : carte réglée
  sur SA largeur (`@container`, texte à côté de l'image dès 576 px). Fond paysage
  (`backdrop_url`) → plein cadre à droite, le rendu de la maquette ; sans fond (cas
  des titres actuels) → l'affiche officielle entière sur son ambiance floutée, même
  adresse d'image (un seul téléchargement). Le visuel paysage de la maquette était
  une image générée (son README) : jamais repris. Pastille `heroBadge` (À la une,
  Nouveau film, sinon le type). Flèches, indicateurs, ← →, glissement du doigt.
- **Panneau de droite** : les favoris du compte (trois premiers de Ma liste) s'il y
  en a ; sinon « À découvrir — Des suggestions à ajouter à votre liste »
  (`suggestionsFor` : jamais un titre déjà dans la liste). Sous la bannière quand la
  place manque.
- **Catalogue** : vignettes `TitleTile` (11:10, affiche cadrée sur son haut, genre,
  titre et durée posés dessus) ; « À l'affiche » filtrable Tout / Films / Séries
  (`kindFilters`, seulement si les deux types existent) ; carte « L'espace des
  talents » → Clips s'il y en a, sinon les artistes de Rivendy Musique
  (`talentsTarget`). « Continuer à regarder » inchangé sur le fond : une VRAIE
  position seulement.
- Couleurs nouvelles : `--rvp-frame`, `--rvp-side`, `--rvp-card`, `--rvp-edge`,
  `--rvp-deep`, `--rvp-sage` (relevées sur la maquette) ; l'accent reste le vert de
  la marque (`--rv-primary-light`), pas le vert menthe de la maquette.
- Vérifié localement : visiteur de 390 à 1920 px (aucun débordement, aucune erreur
  console), compte SIMULÉ dans le navigateur (session factice, lectures du compte
  servies localement, écritures interceptées, rien envoyé au serveur), clavier,
  pannes simulées. Avec un vrai compte : à essayer par le propriétaire.

## Refonte « Emerald Cinema » de Play du 2026-10-24 (branche `feat/play-emerald`)

Brief du propriétaire (« RIVENDY PLAY — EMERALD CINEMA ») et nouvelle maquette de
référence : passer d'un tableau de bord à une salle de cinéma, sans rien changer aux
données, aux routes, au compte, à la lecture ni à Supabase.

- **Jetons** (`app/site.css`) : palette du brief — fonds #020907 / #04120D, surfaces
  #071A14 / #0A211A, vert Play #00D6A3 (accent), #47FF7A et #6DFF45 réservés aux
  halos. « Texte discret » du brief (#688078) trop faible sur les cartes (4:1) :
  gardé en `--rvp-faint` pour le décor, `--rvp-muted` éclairci (#7E968D, 5,2:1).
  Rayons, ombres, courbe et durées (`--rvp-fast/base/slow`, `ease-rvp`) dans
  `@theme` ; recettes de classes dans `features/play/play-theme.ts`. Effets
  (atmosphère, grain, verre, voiles de bannière, squelettes, fondus, parallaxe liée
  au défilement) : classes `rvp-*` de site.css, coupées si l'on réduit les animations.
  Anciens jetons `--rvp-card/side/deep/panel/sage` supprimés.
- **Polices** : Urbanist (titres) et Inter (interface), celles de l'application,
  chargées par `app/play/layout.tsx` (next/font, sur /play seulement ; Inter sans
  préchargement pour laisser passer l'image de la bannière).
- **Composants** (un fichier par rôle) : `play-shell` (coque, ambiance de page,
  navigation basse), `play-sidebar`, `play-header`, `play-footer` (+ « À propos »),
  `play-brand`, `play-hero` (CinematicScene, CinematicHero, HeroMetadata, PlayButton),
  `play-cards` (MediaCard 4:3, ResumeCard et ClipCard 16:9, PosterCard), `play-talents`
  (illustration SVG dessinée : projecteur, micro, foule — aucune photo inventée),
  `play-home` (accueil), `play-hooks` (positions, Ma liste), `play-ui` (MediaRow,
  grilles, états), `play-views` (catalogues, fiches, Ma liste, Récents, recherche).
- **Bannière « key art »** : l'affiche n'est plus dans une carte à droite ; elle EST la
  bannière — grande, cadrée sur son haut (visages), fondue vers le texte et le bas,
  avec son extension floutée derrière et un halo émeraude. Fond paysage
  (`backdrop_url`) → plein cadre. Une SEULE image téléchargée : même adresse et mêmes
  `sizes` pour le décor, l'image nette et l'ambiance de la page (`usePageBackdrop`).
  Taille du titre d'après sa longueur (`heroTitleSize`). Téléphone : affiche en 4:5
  d'un bord à l'autre, sous la barre du haut transparente.
- **Coque** : menu flottant (complet ≥ 1280 px, en icônes de 768 à 1279 px — la
  tablette a désormais le menu au lieu de la navigation basse), barre du haut
  transparente puis en verre au défilement, ambiance de page (image du titre floutée
  derrière le haut de l'accueil, des fiches, des catalogues et de Ma liste, mêmes
  tailles que l'image affichée : aucun téléchargement de plus).
- **Accueil** : bannière + « À découvrir » (verre) ; « Continuer à regarder » en cartes
  16:9 (reprise directe, barre d'avancement) ; « À l'affiche » 4:3 (rangée glissante
  sur téléphone, trois colonnes ensuite) avec « L'espace des talents » dans la colonne
  du panneau, même haut et même bas que les cartes.
- **Pas de « Rivendy Play Original »** : aucune colonne ne dit qu'un titre est une
  production originale ; la bannière dit la raison réelle (« À la une », « Nouveau
  film », le type). Une section Originals demanderait une colonne (zone protégée).
- Vérifié (Chromium sans fenêtre, de 390 à 1920 px) : aucun débordement, 0 erreur
  console, parcours carrousel / filtres / Ctrl K / recherche / « À propos » / « + »
  sans compte / panne / chargement, tabulation (contour vert 26/26), animations
  réduites ; compte SIMULÉ (reprise, épisode en cours, favoris, compteur, menu,
  ajout et retrait — écritures interceptées, rien envoyé). Marketplace et Musique
  inchangées. `npm run check` OK (play 25/25).

## Mini-lecteur vidéo de Play (2026-10-31, branche `fix/play-continuite`)

- **Avant** : la vidéo vivait dans la page de lecture ; aller vers la marketplace ou la
  Musique la coupait (source vidée), revenir la relançait de zéro. L'image dans l'image du
  navigateur mourait avec la page.
- **Maintenant** : `features/play/player/play-dock.tsx` — UNE lecture vidéo montée à la racine
  (`app/providers.tsx`, comme la Musique), rendue par portail dans une « scène » DÉPLACÉE entre
  la page (`<KeepVideo>`) et le mini-lecteur. Même balise, même hls.js, même comptage.
  Films/épisodes (`WatchView` entier) et clips (`ClipPlayback`).
- **Piège** : le déplacement doit être SYNCHRONE (effet de mise en page). Une `<video>` détachée
  du document plus d'une tâche est mise en pause par le navigateur (mesuré : 50 ms suffisent).
- **Règles** (= app) : quitter pendant la lecture → mini-lecteur ; en pause / finie / aperçu /
  erreur → fermeture. Une seule vidéo à la fois. Croix = pause + tout libéré. Changement de
  compte → fermeture. Fin d'épisode en mini : pas de changement de page.
- **Piège corrigé** : `WatchView` dépendait de l'objet `user` (recréé par supabase-js au
  rafraîchissement du jeton) → la lecture se redemandait et repartait. Dépendre de `user?.id`.
- Vérifié en local (Chromium) : clips sans compte, films/épisodes avec un compte SIMULÉ
  (écritures interceptées) — 1 seul manifeste chargé sur tout le parcours.

*Dernière mise à jour : 31 octobre 2026 (mini-lecteur vidéo de Play)*

## Lot 4 de l'audit 20 (2026-11-06, branche `fix/audit20-lot-4`)

Source : `rivendy-docs/docs/audit-rivendy/20_AUDIT_PRE_DEPLOIEMENT_ECOSYSTEME_2026-10-22.md`. Aucun SQL.

- **Panier et commande** : règles pures dans `features/cart/cart-logic.ts` (`npm run check:cart`).
  Chaque article s'affiche dans la monnaie de SON marché (`formatMoneySums`), jamais d'addition
  entre monnaies, sur la page panier comme dans le panneau latéral de l'accueil
  (`right-sidebar.tsx`). Un panier de plusieurs pays est signalé, puis bloqué à la commande. Un
  seul bouton Commander suffit : on ne commande que dans le marché d'origine (`foreign_market`).
- **Piège d'essai** : en `npm run dev`, le panier se vide à chaque rechargement complet. StrictMode
  rejoue la restauration après que la première écriture a mis `[]` dans localStorage. Ce n'est pas
  un bug de production : essayer le panier en naviguant dans le site, sans recharger.
- **Relectures au retour sur l'onglet** : chaque passage de masqué à visible émet `SIGNED_IN`, donc
  un nouvel objet `user`, et relance les écrans qui dépendent de `[user]`, Mes commandes compris.
  Ce n'est pas une boucle : dans le panneau navigateur de Claude, ces passages s'enchaînent.
- **Stock** : `cappedQuantity` suit le verrou de `secure_create_order`. Stock non renseigné : pas
  de plafond.
- **Variantes** : `VariantSelects`, au panier et à la commande, « Commander maintenant » compris.
- **Numéros** : `validatePhone` sur l'acheteur, et sur le payeur quand le moyen choisi n'est pas
  le cash.
- **Mes commandes** : `ORDER_COLUMNS` liste ce que la page affiche, sans commission ni part
  vendeur. Un champ affiché plus tard dans `OrderCard` s'y ajoute en même temps, sinon il reste
  vide sans erreur. Le tableau de bord du profil a sa propre liste, tout aussi courte.
- **Recherche** : `ilikeOrFilter` (`features/search/search-logic.ts`, `npm run check:search`) met
  la valeur entre guillemets dans `.or()`, seule façon d'accepter `( ) , .`.
- **Déconnexion** : `CartProvider` vide le panier et l'achat immédiat quand le compte passe de
  connecté à déconnecté. Un visiteur garde le sien. Il lit `useAuth()` : il doit rester sous
  `AuthProvider` (`app/providers.tsx`).
- **Refus du serveur** : tout code de `secure_create_order` a sa phrase dans
  `lib/utils/order-errors.ts`. Un nouveau code s'ajoute aussi à la liste de
  `order-errors.test.mjs` (`npm run check:order-errors`), sinon il s'affiche brut.
- **Écartés** : WEB-6 (le garde de marché revient à la commande), WEB-8 (paramètre ignoré par le
  serveur, l'app envoie la même chose), WEB-12 (changement serveur), WEB-14 (replis sur le marché
  par défaut, à traiter à part), WEB-18 (faible gain, nouvelle interface), WEB-19 (SQL et phrase
  d'autorisation).
- **Parité** : le repli de paiement de l'app garde HaloMoney sans numéro (`payment_method.dart`,
  zone protégée).

---

## Cartes publicitaires de Rivendy Musique (2026-11-06)

Maquette validée par le propriétaire. La même règle que l'application, avec le même compte.

- **Accueil** : `MusicAdCarousel` (music-home-hero.tsx) : les bannières `web_category_banner` ciblées `musique` défilent
  toutes les 4 s en haut de l'accueil, jamais pour un abonné.
- **Pendant l'écoute** : `MusicPosterHost` (music-poster.tsx), monté dans `MusicShell` : compte gratuit, carte blanche centrée
  sur un voile gris, croix tout de suite, se ferme seule. Le voile ne couvre jamais le lecteur du bas. Il écoute le lecteur et
  ne lui parle jamais : le son ne dépend pas de la carte.
- **Qui voit quoi** : le serveur décide (`music_poster_plan`, position `web_music_poster`). Rien pour un abonné, rien en cas de panne.
- **Rythme** : `posterSlots` (music-logic.ts), compté sur le temps écouté (`addListened`). Miroirs à garder alignés :
  `musique_poster_logic.dart` (app) et `lib/music-poster.ts` (dashboard), mêmes exemples dans leurs tests.
- **Chaque affichage compte** (`trackAdDisplay`) : pas de limite d'une vue par session, une carte peut revenir sur un autre titre.

## Radios en direct de Rivendy Musique (2026-11-11, branche `feat/radio-direct`)

Vraies stations (Comores, océan Indien, monde) sur `/music/radio`, et un aperçu privé par station sur
`/music/radio/apercu/<jeton>` (noindex, interdit dans robots.ts, aucun compte demandé, aucune écoute comptée). Phrase du
propriétaire : « Je t'autorise à toucher le lecteur et la règle de sécurité du site pour la radio en direct ».

- **Données** : `music_radio_list(marché)` et `music_radio_preview(jeton)` seulement (SQL `20261111_1200_radio_direct.sql`,
  dépôt dashboard) : radios en ligne AVEC la lettre signée de la station ; la base refuse « en ligne » sans elle.
- **Lecteur à part** (`features/music/radio/radio-player.tsx`) : son propre `<audio>`, monté dans `app/providers.tsx` ; le
  lecteur des titres (`music-player-provider.tsx`) n'est PAS touché. Les deux se coupent par `MEDIA_PLAY_EVENT`
  (« radio » / « music »), comme la vidéo de Play. Dans la coque Musique, `RadioBar` prend la place de la barre de musique
  tant qu'une radio est choisie ; ailleurs, `RadioDock` flotte en bas (jamais une radio qu'on ne peut plus arrêter).
- **Direct** : pas de barre ; reprendre après une pause repart au direct ; coupure retentée 3 fois (2, 5, 10 s), puis
  « ne répond pas » ; 15 s sans son = coupure. Compteur `music_radio_listen` au début puis toutes les 60 s (comptes connectés).
- **CSP** : `media-src … https:` (SON seulement, 2026-11-11) ; `connect-src`, scripts et cadres restent fermés. Jamais `http:`.
  Une radio HLS ne joue que si le navigateur lit le HLS lui-même (sinon : « écoutez-la dans l'application »).
- **Écouter demande un compte** (comme la musique) : `inviteLogin`, sauf l'aperçu privé.
- Règles pures : `radio-logic.ts`, tests `radio-logic.test.mjs` (`npm run check:radio`, dans `npm run check`) — mêmes
  exemples que l'app (`musique_radio_test.dart`).

## Publier depuis le site : bouton Publier, espace artiste, studio Musique (2026-11-11, branche `feat/publier-site`)

Demande du propriétaire : sans application iOS, les utilisateurs d'iPhone ne pouvaient ni demander un compte artiste ni
publier de musique (le site renvoyait vers Google Play). Canevas validé (lots 0 à 2). Aucun SQL : le site appelle les
MÊMES fonctions que l'app.

- **Lot 0 · Publier partout** : `PublishMenu` (features/publish/publish-menu.tsx) remplace « Vendre » dans l'en-tête de la
  marketplace, visible à toutes les tailles (avant : au-dessus de 1280 px seulement) ; feuille en bas sur téléphone, menu
  au-dessus. Entrées : article (/sell), sortie musicale (studio, ou espace artiste si le compte n'est pas validé). Musique :
  `MusicPublishButton` (studio/music-publish.tsx), bouton en haut de la colonne et, sur téléphone, rond citron « + » dans
  la barre du haut (choix du propriétaire, 11/11 : la barre du bas garde ses 5 onglets avec la Radio, un 6e ne tient pas
  sur 375 px) ; feuille = musique_publish_sheet.dart (mêmes cas, mêmes libellés, `publishPhase`). Clips, Shorts et stories : pas
  d'entrée tant que leur lot n'est pas livré (aucun faux bouton).
- **Lot 1 · Espace artiste** (`music-artist-space.tsx`, `studio/artist-profile-form.tsx`) : demande, « Modifier ma demande »,
  « Corriger et renvoyer », profil d'un artiste validé (nom verrouillé → `play_artist_request_name`, « Publier aussi sur Rivendy
  Musique » → `play_artist_set_music`, origine → `music_artist_set_origin`), tout par `play_artist_save`. Photo carrée et
  bannière 16:9 recadrées au centre et compressées (`cropToAspect`, services/image-upload.ts : 1080 px, JPEG 75 %), envoyées
  dans `avatars/<uid>/` et `banners/<uid>/` (la seule adresse que le serveur accepte).
- **Lot 2 · Studio** : /music/studio (`StudioReleasesView`) et /music/studio/[id] (`ReleaseEditor`, « nouvelle » = création),
  noindex et exclus de robots. Appels de studio_service.dart : `music_artist_release_save|submit|withdraw|delete`,
  `music_artist_track_save|delete`, `music_artist_tracks_reorder`, `music_my_release_stats` ; pochette dans
  `music-images/artists/<artist_id>/`. Fichiers audio : `musique-artist-upload` (url → PUT direct vers R2 → confirm), file
  unique hors des écrans (`studio/upload-manager.ts`, comme PlayUploadManager) : on peut quitter l'éditeur, l'envoi continue ;
  fermer l'onglet demande confirmation ; coupure réseau → « Renvoyer » sans rechoisir le fichier. Ordre des titres par
  flèches Monter/Descendre (le glisser-déposer tactile n'existe pas sur iPhone). En plus de l'app : la liste « Avant l'envoi »
  montre tout ce qui manque d'un coup.
- **Règles pures** : `studio/studio-logic.ts`, miroir de studio_models.dart, artist_models.dart, musique_publish_sheet.dart et
  musique_origins.dart ; `npm run check:studio` (mêmes cas que les tests de l'app).
- **CSP** : `https://*.r2.cloudflarestorage.com` ajouté à `connect-src` (dépôt des fichiers audio).
- ⚠️ **Prérequis Cloudflare** : le CORS du compartiment R2 `rivendy-musique` n'acceptait que `https://admin.rivendy.com` (réglage du
  2026-10-16) ; y ajouter `https://www.rivendy.com` (PUT, HEAD, en-tête Content-Type), sinon l'envoi des titres échoue depuis le site.

## Publier des vidéos depuis le site : clips et Shorts (2026-11-11, branche `feat/publier-videos`)

Suite de la publication depuis le site (lots 3 et 4, canevas validé). Aucun SQL, aucune fonction serveur modifiée
(PROTECTED_ZONES §1.9) : le site appelle les MÊMES fonctions que l'app, telles quelles.

- **Entrées** : « + Publier » de la marketplace gagne « Un Short » et « Un clip musical » (cadenas « Artiste » sans compte
  validé) ; Rivendy Play et Rivendy Clips gagnent « Créer » (`features/play/create/create-menu.tsx`, play_create_sheet.dart sans
  « Faire un live ») : en tête de colonne sur tablette et ordinateur, rond « + » dans la barre du haut sur téléphone (la barre du
  bas a déjà 5 onglets). Sans compte : la connexion.
- **Envoi** (`create/create-api.ts`) : `create-video-upload` avec `resumable` + `upload_length` → adresse **tus** ; le navigateur
  envoie DIRECTEMENT chez Cloudflare Stream par morceaux de 5 Mio (PATCH), relit la position (HEAD → `Upload-Offset`) après une
  coupure et reprend, 5 fois au plus (1, 2, 4, 8, 16 s) — miroir du TusUploader. CORS de Cloudflare vérifié le 11/11 (`*`,
  PATCH/HEAD, `Upload-Offset` exposé) ; la CSP autorisait déjà upload.cloudflarestream.com et upload.videodelivery.net. Un envoi
  raté ou annulé rend sa place du quota (delete-video). UN envoi vidéo à la fois pour tout le site (`create/video-uploads.ts`,
  comme PlayUploadManager) : bandeau `VideoUploadBanner` monté dans `app/providers.tsx`, masqué quand la page montre l'envoi
  (`VideoUploadCard`) ; fermer l'onglet pendant l'envoi demande confirmation ; « Renvoyer » relance le même fichier.
- **Lot 3 · clips** (`clips/clips-artist-space.tsx`, `clips/clip-form.tsx`, /play/clips/artiste/[id], « nouveau » = envoi) :
  artiste validé, 10 min, 200 Mo, 10 par mois, vidéo entière ; adresse demandée AVANT (quota affiché dans la page), puis
  `play_submit_clip` et `play_clip_link_track` ; Mes clips : Voir, Modifier (texte seul : `play_update_my_clip`),
  Désactiver/Activer, Qui peut commenter (`play_set_comments_mode` 'title'), Supprimer.
- **Lot 4 · Shorts** (`create/short-flow.tsx` sur /play/shorts/nouveau, `create/my-shorts.tsx` sur /play/mes-shorts) : pour quoi
  → article (recherche, « Sans vidéo », remplacement confirmé) → vidéo de 30 s → légende et règles (Short libre). Short libre :
  `play_submit_short` (règles acceptées, vérifié avant publication, réponse perdue → vérifié avant suppression) ; article :
  `create-video-upload` kind product + `context: 'play'` puis `attach-video` ; nouvel article : la vidéo passe à /sell
  (`create/sell-handoff.ts`, le formulaire accepte alors 30 s et envoie avec `context: 'play'`). Pas d'outil de coupe sur le
  site : il explique comment couper la vidéo sur le téléphone. Pas de fil Shorts sur le site (app + lien partagé).
- **Règles pures** : `create/create-logic.ts` (miroir d'artist_models, play_create_service, shorts_service, video_service) ;
  `npm run check:create`.
- Pages personnelles noindex et exclues de robots.ts (/play/shorts, /play/mes-shorts, /play/clips/artiste/…).

## Formules simplifiées, lot 3 : Rivendy+, Rivendy Pass, livraison au panier (2026-11-17, branche `feat/formules-lot3`)

Canevas validé le 17/11 (11 planches), phrase du propriétaire : « Je t'autorise à toucher le panier, les pages Rivendy+ et
Pass, les abonnements et les boosts du site (formules, lot 3) ». Grille : `rivendy-docs/docs/rivendy-plus/GRILLE_FORMULES_2026-11-14.md`.
**Aucun SQL** : le site appelle les fonctions du lot 1 (en production depuis le 15/11), il ne calcule ni prix, ni droit, ni
réduction. L'app suit au lot 4 (parité).

- **Rivendy+** (`features/plus/`) : `/plus` refondue (avantages rangés « vendre / acheter / regarder » et tableau Gratuit ou
  Rivendy+ lus dans `rivendy_offer_entitlements_resolved('free' | 'month', marché)` ; un droit à zéro n'est jamais promis : à
  Djibouti, pas de livraison) ; `/plus/abonnement` = « Mon Rivendy+ » : statut (Rivendy+, ancien Certifié / Pro via
  `rivendy_entitlements().legacy_seller`, gratuit), « Ce mois-ci » (boosts `get_boost_credit_status`, livraisons offertes
  `rivendy_entitlements().delivery`), demandes RVP- ET RVD- à payer (même carte : référence, consignes, déclaration), titres
  du Pass acquis, historique commun. `?demande=` (Rivendy+) et `?deblocage=` (Pass) mettent la demande en avant.
- **Rivendy Pass dans Play** (`features/play/pass-*.ts(x)`) : `play_titles.pass_unlockable` lu (GRANT anon du lot 1) ;
  pastilles d'affiche : prix du Pass du pays (vert, `play_unlock_prices`, une lecture par visite), Rivendy+ (or) ; filtre
  « Libres / À débloquer / Rivendy+ » dans Films et Séries (si deux niveaux au moins) ; fiche film : 9 états
  (`play_unlock_offer` + `my_play_unlocks`, `filmState`), aperçu « les N premières minutes » si `play_title_previews` prêt ;
  série : épisode par épisode, épisode offert, carte « saison entière » (repère « au lieu de ») ; fenêtre `UnlockSheet` (feuille
  de Play) : choisir → référence RVD- → déclarer → vérification. **Mobile money seulement** (le guichet ne lit pas encore
  RVD-, décision du 16/11) ; vente fermée dans le pays (`sale_open`) = message, pas de demande. Lecteur : « bloqué » et fin
  d'aperçu proposent « Débloquer » (fiche du titre) ; l'épisode suivant n'est enchaîné que si Rivendy+ ouvre tout
  (`grant.unlocked` = Pass, ce contenu seulement).
- **Panier** (`features/checkout/delivery-benefit.ts`) : `rivendy_delivery_quote(produits, tarif)` dès que l'adresse est
  choisie (compte connecté) ; ligne de réduction, précision (« 1 sur 2 ce mois-ci »), coup de pouce près d'un seuil (60 % du
  seuil au moins), rappel Rivendy+ à un compte sans livraison offerte ; total et consigne mobile money = part de l'acheteur.
  Avant ce lot, le site affichait le tarif plein alors que le serveur réduisait déjà (15/11). Confirmation : totaux RENDUS par
  `secure_create_order` (panier multi-vendeurs : le dernier `delivery_group` fait foi). Mes commandes : part de Rivendy
  (`delivery_rivendy_share_kmf`, `delivery_benefit`).
- **Vendeur** : `/seller/subscription` = « Rivendy+ pour vendre » (plus aucune vente Certifié / Pro ; ancienne demande en
  attente toujours affichée) ; `/seller/boost/[id]` = boosts inclus seulement (Bronze / Argent / Or et leurs prix retirés) ;
  story : choix 24 h / `story_max_hours` (`toggle_story(p_hours)`), story vidéo pour tous ; quotas vidéo lus dans
  `my_video_quota` (15 s / 30 s, publications du jour) ; messages QUOTA_EXCEEDED `daily` / `online` (nombre jamais affiché).
  `lib/utils/seller-offer-prices.ts` gardé (seuil de retrait, grille encore vendue par l'app jusqu'au lot 4).
- **Textes** : réglages, pied de page, aide, conditions (« L'abonnement Rivendy+ et le Rivendy Pass sont payants… »),
  Mes ventes, espace vendeur. Le badge « Certifié » des boutiques reste.
- Essais : `npm run check:plus` (13), `check:pass` (8), `check:delivery` (11), `check:create` (13). tsc 0, lint 0.

## Audit 22, lot 3 : caisse, numéro, promesses Premium, cache, recherche (2026-11-26, branche `fix/audit22-lot-3`)

Phrase du propriétaire (26/11) : « Je t'autorise à toucher la caisse du site et le changement de numéro pour l'audit 22 ».
Aucun SQL, aucune fonction Edge. Proposition : `rivendy-docs/docs/audit-22-2026-11-23/lot3-proposition/`.

- **Caisse Mobile Money (MKWEB-1)** : plus aucune consigne d'envoi ni référence de transaction AVANT la commande (l'argent
  partait avant que la commande existe). Numéro payeur obligatoire (`p_payer_phone`) ; `p_transaction_ref` toujours NULL ;
  la consigne n'apparaît que sur l'écran de confirmation : `createdTotals.amountDue` (montant du serveur), numéro Rivendy,
  numéro payeur, motif `CMD-…`. L'équipe saisit sa référence en confirmant la réception (`admin_mark_order_paid`).
  Déclarer la référence de l'acheteur après coup demanderait une fonction en base (`declare_order_payment`, pas faite).
- **Changement de numéro (COMPTES-2)** : `phoneDigitsOf`, `phoneChangeMovesLogin`, `phoneChangeMessage`
  (`lib/utils/phone-validator.ts`, MIROIR de l'app `phone_login.dart`). Autres chiffres que le numéro de connexion →
  invite mot de passe → `change-phone` (profil ET identifiant ensemble) → `refreshSession` ; présentation seule → profil.
- **Promesses Premium (PLAY-2)** : `PREMIUM_VIDEO_ON_WEB = false` et `PREMIUM_VIDEO_WHERE` (`features/plus/plus-logic.ts`).
  Tant que la clé de signature Cloudflare Stream n'est pas posée, aucune vente ne promet les films Premium « sur le site » ;
  le Pass prévient AVANT le paiement (Android seulement). Passer à `true` le jour où la lecture web est vérifiée.
- **Cache (MKWEB-2)** : dans les fonctions `unstable_cache` (catalogue, fiche, similaires, boutique, annuaire), une erreur
  Supabase LÈVE (un échec n'est pas mis en cache) et n'est rattrapée qu'hors du cache ; une fiche absente n'est jamais
  en cache (sentinelle `not_cached_miss`).
- **Recherche de l'en-tête (MKWEB-3)** : `fetchProducts` utilise `ilikeOrFilter` (même filtre que /search).
- Essais : `npm run check` en entier (typecheck, lint 0, 194 vérifications) ; `check:phone` 12, `check:plus` 14.

## Audit 22 : recherche sans ponctuation (2026-11-26, branche `fix/audit22-recherche-ponctuation`)

Mesuré en ligne après le lot 3 (`3354ae3`) : la requête ne cassait plus, mais `ilikeOrFilter` cherchait le texte EXACT,
ponctuation comprise : « (mkoumi) » → 0 alors que « mkoumi » → 2 (« Robe Mkoumi », « Robe Mkoumi droite ») ; « robe. » → 0.
- `searchPattern` (`features/search/search-logic.ts`) : les mots dans l'ordre, séparés par `%`, ponctuation et espaces
  ignorés (« iPhone 13 (128 Go) » → `%iPhone%13%128%Go%`) ; un mot = lettres (accents, signes diacritiques) et chiffres,
  forme NFC ; `%` et `_` ne sont jamais des jokers ; 10 mots au plus ; ponctuation seule (« ... ») cherchée telle quelle.
- Même fonction pour /search et la recherche de l'en-tête (`fetchProducts`). L'app a le même défaut (MKAPP-16,
  `product_service.dart`, texte sans guillemets) : à porter au lot 4.
- Essais : `check:search` 10 (dont une simulation d'ILIKE sur des titres relevés en ligne le 26/11) ; `npm run check`
  en entier (typecheck, lint 0, 199 vérifications).

## Audit 22, lot 4 : numéros comoriens à 7 chiffres, partie site (2026-11-26)

Phrase du propriétaire : « Je t'autorise à toucher l'authentification de l'app et du site (règle des numéros
comoriens), change-phone et recover-account, et la caisse de l'app pour l'audit 22 ».
- `phoneDigitsOf` : 7 à 15 chiffres (avant 8), comme l'app, l'inscription et `_shared/phone-login.ts` ; un compte à
  7 chiffres qui change de numéro local passe désormais par change-phone (mot de passe). `phoneChangeMessage` :
  « 7 à 15 chiffres ».
- `loginDigitCandidates(phone, countryId)` : un numéro saisi en local essaie aussi « indicatif du marché + numéro »
  (compte déplacé vers +269… joignable par « 321 45 67 ») ; `signInWithPhone(…, country?.id)` (login-form.tsx).
- « Récupérer mon compte » : `invalid_phone` dit d'ajouter l'indicatif (+269).
- À déployer EN MÊME TEMPS que la règle serveur (change-phone, recover-account). Essais : `check:phone` 14 ;
  `npm run check` en entier.

## Rivendy Musique, lot M1 de l'audit 23 (2026-12-11, branche `feat/musique-m1`)

Choix du propriétaire sur le canevas « Rivendy Musique — lot M1, propositions » : « Sortie 2, Artiste 1, Accueil 1,
texte C ». Côté site (l'app a le reste : pilules de la page d'une sortie, « Ma musique », genres vides masqués —
le site masquait déjà les genres vides et avait déjà Aléatoire et « Plus de l'artiste ») :
- **Page artiste, « un rayon par type »** : `discography()` (`features/music/music-logic.ts`, testée) range les
  sorties en Albums, EP, Singles (ordre reçu, rayon vide caché, un type inconnu avec les singles comme dans l'app) ;
  `ArtistView` affiche une `Section` par type (titre + « 2 albums »), avec `ReleaseShelf`.
- **Texte C** (faux depuis la publication automatique du 28/11) : accueil vide « … publiés par les artistes … ;
  Rivendy veille au respect des droits » ; menu Publier (`features/publish/publish-menu.tsx`) : « Single, EP ou album,
  publié par vous ; Rivendy veille au respect des droits ».
- Essais : `node --test features/music/music-logic.test.mjs` 34/34 ; `tsc` 0 ; lint 0.

## Rivendy Musique, lot M2 de l'audit 23 (2026-12-12, branche `feat/musique-m2`)

Décisions du 11/12 (toutes « recommandé ») et phrase Supabase du 12/12 ; écrans des recommandations du canevas
« lot M2, propositions » (« Paroles 2, Crédits 3, Invités 1, Studio 1 », accord de l'invité). Miroir de l'app
(`feat/musique-m2` de rivendy_app). SQL `20261212_1000…_1030_musique_m2_*` APPLIQUÉ le 12/12 (dashboard `master`
`5a5bd21`) ; le fichier 5 (minimum à l'envoi) attend la prochaine version de l'app.
- **Lecture** : `featParts`, `linkedGuests`, `trackCredits`, `rightsLines`, `lyricsText` (`music-logic.ts`) ;
  `RELEASE_COLUMNS` + `label_name, p_line` ; `TRACK_RELEASE_PAGE_COLUMNS` (crédits + `music_track_guests`) pour la
  page d'une sortie seulement ; `fetchLyrics` (paroles à part, jamais dans les listes), `fetchLinkedGuests`,
  `fetchAppearances` (`music-api.ts`).
- **Écrans** : sous-titre des titres « Artiste · feat. Invité » avec lien pour un invité qui a accepté
  (`TrackSubtitleLinks`, `music-ui.tsx`) ; menu « … » : « Aller à l'artiste · Nom » par invité lié ; page d'une
  sortie : label et ℗ sous la date, bouton « Crédits » → fenêtre (`music-credits.tsx`) ; page artiste : rayon
  « Apparitions » ; lecteur agrandi : bouton « Paroles » → vue plein écran vert profond (`player/lyrics.tsx`).
- **Studio** : fenêtre d'un titre en quatre rubriques (titre, invités, paroles, crédits) + « Ajouter un invité »
  (recherche d'artistes ou nom libre) ; label et ℗ (`saveRights`, `music_artist_release_rights_save`) ; règle du
  type (`kindRule`) et minimum dans « Avant l'envoi » (`minTracksProblem`) ; « Mes sorties » : demandes de featuring
  (Accepter / Refuser) et « Mes featurings » (Retirer) (`StudioFeaturings`).
- Vérifié : types 0 erreur, lint 0, `check:music` 36/36, `check:studio` 18/18. Écrans PAS vus au navigateur (pas de
  `npm run dev` sans demande du propriétaire).

## Rivendy Musique, lot M3 de l'audit 23 (2026-12-12, branche `feat/musique-m3`)

Playlists Rivendy : préparées par l'équipe au dashboard (« Playlists Rivendy », EN LIGNE depuis le 12/12, `master`
`931f3a6`) ; SQL `20261212_1100…_1120_musique_m3_*` APPLIQUÉ le 12/12. Une playlist Rivendy est une playlist SANS
propriétaire (`is_rivendy`) ; la base ne rend que celles EN LIGNE. Écrans des recommandations du canevas « lot M3,
propositions » : « Accueil 1 », « Pochette 1 », « Page 1 ».
- **Logique** (`music-rivendy.ts`, + test 5) : les 8 couleurs de pochette (MÊMES valeurs que le dashboard
  `lib/music-rivendy-playlists.ts` et l'app), marchés (aucun = tous, comme une sortie), « Mise à jour le 12 déc. »
  (`tracks_updated_at`, sinon la mise en ligne), ordre de l'accueil (`home_rank`).
- **Pochette** (`rivendy-playlist-cover.tsx`) : couleur + ondes (112 / 72 / 40 % du côté, centrées sur le coin haut
  droit) + « RIVENDY » + nom, FLUIDE (`@container`, unités `cqw` ; « RIVENDY » caché sous 120 px, le nom sous 80 px)
  — ou l'image téléversée.
- **Accueil** : rayon « Playlists Rivendy » (« Choisies par l'équipe Rivendy » — pas de promesse « chaque semaine »)
  avant « Les nouveautés », seulement sur « Pour toi » ; chargé avec l'accueil (`fetchRivendyPlaylists`, une panne
  ne prive pas du reste).
- **Page** (`RivendyPlaylistView`, `music-rivendy-views.tsx`) : comme une sortie (lecture, aléatoire, enregistrer,
  partager) ; un titre dont la sortie n'est pas proposée dans le marché est masqué ; playlist hors du marché :
  « Cette playlist n'est pas proposée dans votre pays ». Ni renommage, ni retrait, ni signalement. `fetchPlaylist`
  lit `PLAYLIST_PAGE_COLUMNS` (pochette, marchés). `Playlist.owner_id` peut être null.
- **« Enregistrer »** (`SavePlaylistButton`, `music_saved_playlists`) : action reprise après connexion (genre
  `save_playlist` de `PendingMusicAction`, texte d'invitation) ; événement `save_playlist`. **Ma bibliothèque** :
  `LibraryOverview.savedPlaylists` (JAMAIS dans `playlists`, qui alimente « Ajouter à une playlist ») ; entrée
  « Playlist Rivendy • N titres » avec sa pochette (`LibraryEntry.rivendy`) ; lecture directe filtrée par marché.
- **Recherche** : `music_search_playlists` appelée avec `music_search` (une panne ne prive pas du reste) ; section
  « Playlists » filtrée par marché (`country_ids`).
- Vérifié : types 0 erreur, lint 0, essais 210/210 (dont `music-rivendy` 5/5, `music-logic` 36/36). Écrans PAS vus
  au navigateur (pas de `npm run dev` sans demande ; aucune playlist Rivendy en ligne pour l'instant).

## Rivendy Musique, réactions animées (2026-12-24, branche `feat/musique-reactions`)

Huit réactions choisies par le propriétaire le 23/12 sur une démo (« Je valide tout », puis « Passe au site »). Miroir de
l'app (`feat/musique-reactions` de rivendy_app) : mêmes gestes, mêmes ressorts. Elles AJOUTENT du mouvement : au repos,
aucun écran validé ne change. Aucune dépendance, aucun SQL. Code dans `features/music/motion/` :

| Réaction | Fichier | Où c'est branché |
|---|---|---|
| Ouvrir une sortie, et en revenir | `page-flight.tsx` | `music-shell.tsx` ; `<Cover release={id}>`, `CollectionPage landing` |
| Le Hit du lundi | `hit-arrival.ts` | `HitView` |
| Toucher un titre | `cover-jump.ts` | `playQueue(…, { from })`, `useMiniPlayerMotion` |
| Ouvrir le lecteur, le refermer en tirant | `player-opening.ts` | lecteur agrandi (`mini-player.tsx`) |
| Lecture et pause | `tape.ts`, `player/play-icon.tsx` | cassette, tous les boutons de lecture |
| Changer de titre (téléphone seulement) | `cassette-rail.tsx` | lecteur agrandi ; mini-lecteur : `cover-jump.ts` |
| Avancer | `tape.ts`, `.rvm-minute` (`site.css`) | barre du lecteur agrandi |
| J'aime | `like-burst.ts` | `LikeButton` |

- **Règles** : l'action part d'abord (le son est demandé AVANT tout mouvement) ; l'état final est posé par React, le
  mouvement ne fait que le montrer ; rien ne tourne au repos ni page cachée ; « réduire les animations » = l'état final
  tout de suite (`still()`, relu à chaque geste). Les calculs sont dans `motion-rules.ts` (purs, testés).
- **Une nouvelle carte de sortie** passe `release={id}` à `Cover` ; **un nouveau bouton qui lance un titre** passe
  `from: e.currentTarget` à `playQueue`. Sans cela, tout marche, sans la pochette qui voyage.
- **Retour arrière** (`music-return.ts`) : la page se rouvre là où on l'avait laissée, puis se met à jour. Avant, elle
  repartait d'en haut et se rechargeait : la pochette n'aurait plus eu de carte où revenir. `useLoad(…, { keep: true })`
  est réservé aux données publiques, jamais au compte. Revenu en glissant depuis le bord (iPhone, Android récent), le
  navigateur a déjà montré la page d'avant : la pochette ne refait pas le chemin (`hasUAVisualTransition` ; un vieux Safari,
  qui ne le dit pas, ne la rejoue jamais).
- **Hit** : l'ancien classement ne s'affiche que le temps du mouvement (3 s au plus dès qu'une ligne est à l'écran), une
  fois par semaine et par classement (`rivendy_music_hit_seen_v1`).
- **Lecteur** (`music-player-provider.tsx`) : `sounding` (l'icône ne change qu'au premier son), `beside` (le titre d'à
  côté), `heard` (pendant un chargement, la position du titre d'avant ne s'affiche plus). « Précédent » reprend toujours
  le titre au début après 3 secondes.
- **Pièges** : 1. un arrondi (`border-radius`) dans la même animation qu'un déplacement oblige la page à tout jouer
  elle-même : deux animations séparées. 2. `getAnimations()` recalcule les styles : jamais à chaque image. 3. Une radio
  ne laisse sa place au titre qu'une fois le lien du son arrivé (environ 1 s) : le saut l'attend. 4. Chrome avale le
  toucher qui suit un glissement rapide si `touchmove` n'est pas retenu (`rail.grip`). 5. En développement, la feuille de
  style servie est parfois l'ancienne : vérifier avant de juger. 6. Dans une boucle d'images, compter le temps en entier
  (`elapsed`) : plafonné, le mouvement durait plus longtemps sur un appareil lent.
- **Défaut ancien, PAS corrigé** : si le serveur refuse un titre, celui d'avant continue de jouer alors que l'écran
  affiche le nouveau (`loadAt` ne coupe pas l'ancien son).
- Vérifié : types 0, lint 0, tous les `check:*` au vert (`check:music` 61/61). Essayé en développement sur le PC avec un
  faux serveur et les règles de sécurité du site actives : Chrome (téléphone 390, ordinateur 1280, animations réduites)
  et Firefox 156 (ordinateur seulement) ; essais dans `rivendy_video/reactions_musique/essais/site/`, hors dépôt. Reste
  à essayer sur un vrai téléphone et sur un iPhone (Safari).

## Rivendy Jeux sur le site (2026-12-31)

`/jeux` (accueil), `/jeux/fiche/[id]`, `/jeux/jouer/[id]` : les adresses de l'application. Miroir de `lib/features/jeux/` (vitrine validée
le 26/12) ; code dans `features/jeux/`. Aucune dépendance, aucun SQL.

- **Catalogue** `jeux-catalog.ts` = `game_registry.dart` : changer les deux. **Règles** pures `jeux-logic.ts` (`npm run check:jeux`).
- **Le jeu** tourne dans un cadre servi par `jeux.rivendy.com` (seule origine ajoutée à `frame-src`) et parle par messages
  (`jeux-player.tsx` ; contrat en tête de `rivendy_jeux_production/phare/ecran/hote.js`). Il ne répond qu'à rivendy.com et à
  localhost : dans un aperçu Vercel, il s'ouvre seul, sans la partie du site.
- **La partie** est dans le navigateur, une par compte et par jeu (`jeux_partie_v1:…`). Elle suivra le compte avec la table
  `game_saves` (autorisation attendue). Commencée sans compte, elle est proposée à la connexion, jamais prise d'office.
- **Retour du navigateur** : une entrée d'historique de plus pendant la partie ; le premier retour va au jeu (pause), le suivant sort.
- **La lumière ambre n'est jamais un bouton**, l'or reste à Rivendy+.
- **Menu du site** : sept rubriques serrées et l'espaceur retiré ; la recherche passe de 24 à 150 px sur un grand écran.
