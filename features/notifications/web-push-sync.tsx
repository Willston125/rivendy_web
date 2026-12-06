"use client";

import { useEffect } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { syncWebPush } from "@/features/notifications/web-push";

/**
 * Notifications du site (2026-12-06) : monté une fois dans `Providers`.
 * À chaque chargement et changement de compte, réenregistre le navigateur du
 * compte qui a activé les notifications, ou coupe l'abonnement quand ce compte
 * n'est plus connecté ici. Sans activation sur ce navigateur, ne fait rien et
 * ne charge rien.
 *
 * Appelé depuis un effet, jamais depuis `onAuthStateChange` : une requête
 * Supabase attendue dans ce rappel bloque le verrou de session (auth-provider).
 */
export function WebPushSync() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    void syncWebPush(userId, loading);
  }, [userId, loading]);

  return null;
}
