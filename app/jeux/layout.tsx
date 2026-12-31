import type { ReactNode } from "react";
import { JeuxShell } from "@/features/jeux/jeux-shell";
import { appFontVariables } from "@/lib/app-fonts";

/** Toutes les pages /jeux partagent la coque de Rivendy Jeux (2026-12-31). */
export default function JeuxLayout({ children }: { children: ReactNode }) {
  return <JeuxShell fontClassName={appFontVariables}>{children}</JeuxShell>;
}
