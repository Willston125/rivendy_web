/**
 * Rivendy Jeux sur le site (2026-12-31) — le catalogue, miroir de
 * `kJeuxCatalog` (rivendy_app, lib/features/jeux/catalog/game_registry.dart) :
 * mêmes identifiants, mêmes textes, mêmes règles. Ajouter un jeu = l'ajouter
 * dans les DEUX. Rien n'est listé ici sans jeu réel ni décision de Rivendy.
 *
 * Données pures, sans import : testé sous Node (npm run check:jeux).
 */

export type GameStatus = "draft" | "comingSoon" | "available" | "unavailable";

/** Un jeu web servi par Rivendy (jamais par le site de son créateur). */
export type GameHost = {
  /** Nom du jeu dans chaque message : `{ jeu: key }`, `{ pour: key }`. */
  key: string;
  /** Son adresse ; son origine est la seule à qui l'on parle. */
  address: string;
};

/** Un jeu né DANS un autre : il en partage la partie et s'ouvre par une porte. */
export type GameWithin = {
  gameId: string;
  door: string;
  /** Ce qu'il faut avoir fini pour l'ouvrir ; absent = toujours ouvert. */
  after?: string;
};

export type GameEntry = {
  /** Identifiant STABLE : il range les parties, il ne change plus jamais. */
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  alsoIn?: string[];
  keywords: string;
  status: GameStatus;
  order: number;
  within?: GameWithin;
  rules?: string[];
  cover: string;
  banner: string;
  screenshots: string[];
  facts: { icon: "bolt" | "save" | "wifi" | "check"; title: string; detail: string }[];
  quick?: boolean;
  forTwo?: boolean;
  playsOffline?: boolean;
  megabytes?: number;
};

export const PHARE_ID = "voix-du-phare";
export const DUEL_DOOR = "deux";

/** Les jeux entiers, par identifiant : où ils vivent. */
export const GAME_HOSTS: Record<string, GameHost> = {
  [PHARE_ID]: { key: "phare", address: "https://jeux.rivendy.com/phare/" },
};

const P = "/jeux/phare";
const FIRST_NIGHT = "la première nuit";
const PHARE_MEGABYTES = 5;

/** Ce qui est vrai de La Voix du phare l'est des jeux qui en sont nés. */
const PHARE_FACTS: GameEntry["facts"] = [
  { icon: "bolt", title: "Se joue ici", detail: "Rien à installer, on ne quitte pas Rivendy" },
  { icon: "wifi", title: "Une connexion pour l’ouvrir", detail: "5 Mo la première fois, presque rien ensuite" },
  { icon: "check", title: "Sans publicité, sans achat", detail: "Ni vies ni parties à acheter" },
];

export const JEUX_CATALOG: GameEntry[] = [
  {
    id: PHARE_ID,
    title: "La Voix du phare",
    tagline: "Quatre îles dans le noir. Une seule lampe. La vôtre.",
    description:
      "Les lumières des Comores se sont éteintes. Prenez la lampe du phare, répondez aux pirogues perdues et rallumez les îles, maison après maison. Seul, ou à deux.",
    category: "Quiz",
    alsoIn: ["Aventure"],
    keywords: "question culture generale comores lampe lumiere radio histoire gardien naim naima iles",
    status: "available",
    order: 10,
    cover: `${P}/carre_phare.webp`,
    banner: `${P}/scene_feux.webp`,
    screenshots: [`${P}/capture_1.webp`, `${P}/capture_2.webp`, `${P}/capture_3.webp`, `${P}/capture_4.webp`],
    facts: [
      PHARE_FACTS[0],
      { icon: "save", title: "Votre partie vous attend", detail: "Gardée pour votre compte, sur cet appareil" },
      PHARE_FACTS[1],
      PHARE_FACTS[2],
    ],
    forTwo: true,
    megabytes: PHARE_MEGABYTES,
  },
  {
    id: "la-tempete",
    title: "La Tempête",
    tagline: "Trois lampes. Ramenez-en le plus possible !",
    description:
      "Les pirogues se suivent, la vague monte, et le temps raccourcit. Née dans La Voix du phare, elle se joue seul.",
    category: "Action",
    alsoIn: ["Quiz"],
    keywords: "mer vague orage eclair pirogue bateau chrono vite question",
    status: "available",
    order: 11,
    within: { gameId: PHARE_ID, door: "tempete", after: FIRST_NIGHT },
    rules: ["Une pirogue cherche sa route.", "Répondez avant la vague.", "Trois erreurs, et la mer gagne."],
    cover: `${P}/carre_tempete.webp`,
    banner: `${P}/haut_tempete.webp`,
    screenshots: [`${P}/ecran_tempete.webp`],
    facts: PHARE_FACTS,
    quick: true,
    megabytes: PHARE_MEGABYTES,
  },
  {
    id: "la-grande-fouille",
    title: "La Grande Fouille",
    tagline: "La lampe cherche dans le noir.",
    description:
      "Une énigme, un décor dans le noir, et votre lampe pour trouver l’image. Née dans La Voix du phare, elle se joue seul.",
    category: "Réflexion",
    keywords: "chercher trouver objet cache lampe image noir devinette",
    status: "available",
    order: 12,
    within: { gameId: PHARE_ID, door: "fouille", after: FIRST_NIGHT },
    rules: ["Une énigme s’affiche.", "Promenez la lampe dans le noir.", "Chaque image trouvée rend du temps."],
    cover: `${P}/carre_fouille.webp`,
    banner: `${P}/haut_fouille.webp`,
    screenshots: [`${P}/ecran_fouille.webp`],
    facts: PHARE_FACTS,
    quick: true,
    megabytes: PHARE_MEGABYTES,
  },
  {
    id: "l-enigme-du-soir",
    title: "L’Énigme du soir",
    tagline: "La même pour tout le monde. Un seul essai.",
    description:
      "Chaque soir, une seule énigme, la même pour tous les joueurs. Née dans La Voix du phare, elle se joue seul.",
    category: "Réflexion",
    alsoIn: ["Quiz"],
    keywords: "devinette lune soir jour quotidien question",
    status: "available",
    order: 13,
    within: { gameId: PHARE_ID, door: "soir", after: FIRST_NIGHT },
    rules: ["Une énigme chaque soir.", "La même pour tout le monde.", "Un seul essai. À demain !"],
    cover: `${P}/carre_soir.webp`,
    banner: `${P}/haut_soir.webp`,
    screenshots: [`${P}/ecran_soir.webp`],
    facts: PHARE_FACTS,
    quick: true,
    megabytes: PHARE_MEGABYTES,
  },
  {
    id: "le-duel",
    title: "Le Duel",
    tagline: "Un téléphone, deux joueurs. Cinq maisons, et c’est gagné.",
    description:
      "Le téléphone posé entre vous, la même question pour les deux. Né dans La Voix du phare, il se joue à deux.",
    category: "Quiz",
    keywords: "deux ami famille contre defi versus question",
    status: "available",
    order: 14,
    within: { gameId: PHARE_ID, door: DUEL_DOOR },
    rules: [
      "Posez le téléphone entre vous deux.",
      "Le premier qui trouve rallume une maison.",
      "Cinq maisons, et c’est gagné.",
    ],
    cover: `${P}/carre_duel.webp`,
    banner: `${P}/haut_duel.webp`,
    screenshots: [`${P}/ecran_duel.webp`],
    facts: PHARE_FACTS,
    quick: true,
    forTwo: true,
    megabytes: PHARE_MEGABYTES,
  },
];
