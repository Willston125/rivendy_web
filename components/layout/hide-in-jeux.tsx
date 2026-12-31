"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/** Rivendy Jeux a son propre en-tête et sa fin de page (2026-12-31). */
export const isJeuxPath = (p: string | null | undefined) => !!p && (p === "/jeux" || p.startsWith("/jeux/"));

/** Masque l'élément de la marketplace sur les pages /jeux. */
export function HideInJeux({ children }: { children: ReactNode }) {
  return isJeuxPath(usePathname()) ? null : <>{children}</>;
}
