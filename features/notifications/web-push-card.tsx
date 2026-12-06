"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { BellOff, BellRing, Loader2, MonitorSmartphone } from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import {
  WEB_PUSH_CHANGED_EVENT,
  WEB_PUSH_CONFIG,
  disableWebPush,
  enableWebPush,
  iosBrowserTab,
  pushPermission,
  pushSupported,
  readWebPushRecord,
  type EnableResult,
} from "@/features/notifications/web-push";
import { webPushUiState, type WebPushUiState } from "@/features/notifications/web-push-logic";
import { cn } from "@/lib/utils/cn";

type Failure = Extract<EnableResult, { ok: false }>["reason"];

const FAILURE_TEXT: Record<Failure, string> = {
  denied: "Notifications refusées. Pour les recevoir, autorisez-les pour Rivendy dans les réglages du navigateur.",
  dismissed: "Autorisation non donnée. Vous pouvez recommencer quand vous voulez.",
  unsupported: "Ce navigateur ne peut pas recevoir les notifications de Rivendy.",
  failed: "L'activation a échoué. Vérifiez votre connexion et réessayez.",
};

const STATE_TEXT: Record<Exclude<WebPushUiState, "hidden">, string> = {
  off: "Suivez vos commandes, vos livraisons et les offres même quand le site est fermé.",
  on: "Activées : les notifications de votre compte arrivent aussi sur ce navigateur.",
  denied:
    "Bloquées dans les réglages de ce navigateur. Autorisez les notifications pour ce site (icône à gauche de l'adresse), puis revenez ici.",
  unsupported: "Ce navigateur ne peut pas recevoir les notifications de Rivendy.",
  "ios-home-screen":
    "Sur iPhone et iPad, ajoutez d'abord Rivendy à l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil), puis ouvrez-le depuis son icône.",
};

function subscribe(onChange: () => void) {
  window.addEventListener(WEB_PUSH_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange); // autre onglet
  document.addEventListener("visibilitychange", onChange); // réglages changés ailleurs
  return () => {
    window.removeEventListener(WEB_PUSH_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/**
 * Carte « Sur ce navigateur » de la page Notifications du compte (2026-12-06) :
 * active ou coupe les notifications du site sur cet appareil. Invisible tant
 * que Firebase n'est pas configuré dans Vercel.
 */
export function WebPushCard() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const snapshot = useCallback(
    (): WebPushUiState =>
      webPushUiState({
        configured: WEB_PUSH_CONFIG !== null,
        supported: pushSupported(),
        iosBrowserTab: iosBrowserTab(),
        permission: pushPermission(),
        record: readWebPushRecord(),
        userId,
      }),
    [userId],
  );
  const state = useSyncExternalStore(subscribe, snapshot, () => "hidden" as const);

  if (state === "hidden") return null;

  function activate() {
    if (!userId || busy) return;
    setMessage(null);
    // Demandée DANS le clic, avant tout await : Safari refuse sinon.
    const permission = Notification.requestPermission();
    setBusy(true);
    void enableWebPush(userId, permission).then((result) => {
      setBusy(false);
      setMessage(
        result.ok
          ? { ok: true, text: "Notifications activées sur ce navigateur." }
          : { ok: false, text: FAILURE_TEXT[result.reason] },
      );
    });
  }

  function deactivate() {
    if (busy) return;
    setMessage(null);
    setBusy(true);
    void disableWebPush().then(() => {
      setBusy(false);
      setMessage({ ok: true, text: "Notifications désactivées sur ce navigateur." });
    });
  }

  const on = state === "on";
  const actionable = state === "on" || state === "off";

  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-4 shadow-sm">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E0F2F1]">
          {on ? (
            <BellRing className="h-4 w-4 text-[#007168]" />
          ) : state === "off" ? (
            <MonitorSmartphone className="h-4 w-4 text-[#007168]" />
          ) : (
            <BellOff className="h-4 w-4 text-slate-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#1A1A1A]">Sur ce navigateur</p>
          <p className="mt-0.5 text-xs text-slate-400">{STATE_TEXT[state]}</p>
        </div>
        {actionable && (
          <button
            type="button"
            onClick={on ? deactivate : activate}
            disabled={busy || !userId}
            className={cn(
              "inline-flex h-9 min-w-[7.5rem] shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition disabled:opacity-50",
              on
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-[#009688] text-white hover:bg-[#00897B]",
            )}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {on ? "Désactiver" : "Activer"}
          </button>
        )}
      </div>
      {message && (
        <p className={cn("mt-2 text-sm font-semibold", message.ok ? "text-[#007168]" : "text-red-600")}>
          {message.text}
        </p>
      )}
    </div>
  );
}
