"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { decodeSave, hasGame, MAX_SAVE, readResume, saveKey, savesOf, scopeFor, type GameSave, type Json, type Resume } from "./jeux-logic";

/**
 * Les parties, sur cet appareil : une par personne et par jeu, comme dans
 * l'application (`GameSaveStore`). Rien ne part sur un serveur : la partie
 * suivra le compte quand la table `game_saves` existera
 * (rivendy-docs/docs/jeux/PARTIE_SUR_LE_COMPTE.md).
 */

const CHANGED = "rivendy:jeux-save";

function raw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // navigation privée, stockage refusé : on joue quand même
  }
}

export const readSave = (scope: string, gameId: string): GameSave | null => decodeSave(raw(saveKey(scope, gameId)));

export function writeSave(scope: string, gameId: string, data: Json, resume: Json): boolean {
  const text = JSON.stringify({ data, resume, at: Date.now() } satisfies GameSave);
  if (text.length > MAX_SAVE) return false;
  try {
    localStorage.setItem(saveKey(scope, gameId), text);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

export function removeSave(scope: string, gameId: string) {
  try {
    localStorage.removeItem(saveKey(scope, gameId));
  } catch {
    // rien à effacer
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** Compte supprimé : ses parties s'effacent aussi de cet appareil (promis par la page de confidentialité). */
export function forgetPlayer(userId: string) {
  try {
    savesOf(scopeFor(userId), Object.keys(localStorage)).forEach((k) => localStorage.removeItem(k));
  } catch {
    return; // rien à effacer
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange); // une autre fenêtre joue aussi
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Le joueur : la session Rivendy, rien d'autre. `ready` : on sait qui il est. */
export function usePlayer() {
  const { user, profile, loading } = useAuth();
  const name = String(profile?.full_name || user?.user_metadata?.full_name || "").trim();
  return { ready: !loading, signedIn: !!user, scope: scopeFor(user?.id), firstName: name.split(/\s+/)[0] ?? "", avatar: profile?.avatar_url ?? null };
}

/** Ce que sa partie dit d'elle-même ; null tant qu'il n'a rien commencé. */
export function useResume(scope: string, gameId: string): Resume | null {
  const text = useSyncExternalStore(subscribe, () => raw(saveKey(scope, gameId)), () => null);
  return useMemo(() => {
    const r = readResume(decodeSave(text)?.resume);
    return hasGame(r) ? r : null;
  }, [text]);
}
