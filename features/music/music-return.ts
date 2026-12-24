/**
 * Retour arrière dans la Musique (réaction « Ouvrir une sortie », 2026-12-23) :
 * la page d'avant se remontre telle qu'on l'a quittée, puis se met à jour. Sans
 * cela, la pochette n'aurait plus de carte où revenir. Gardé en mémoire
 * seulement, pour les dernières pages ouvertes.
 */

const KEPT_PAGES = 8;
const kept = new Map<string, unknown>();
let returning = false;

/** Vrai entre « retour » (ou « suivant ») et l'affichage de la page. */
export function markReturning(on: boolean) {
  returning = on;
}

export function keepData(key: string, data: unknown) {
  kept.delete(key);
  kept.set(key, data);
  if (kept.size > KEPT_PAGES) kept.delete(kept.keys().next().value as string);
}

export function keptData<T>(key: string): T | undefined {
  return returning ? kept.get(key) as T | undefined : undefined;
}
