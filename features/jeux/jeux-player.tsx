"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Copy, Download, Expand, RefreshCw, Shrink, WifiOff, X } from "lucide-react";
import { MEDIA_PLAY_EVENT } from "@/features/media/device-id";
import { cn } from "@/lib/utils/cn";
import { GAME_HOSTS, type GameEntry, type GameHost } from "./jeux-catalog";
import { hasGame, isObject, playIdOf, readGameMessage, readResume, reportMessage, roomTopic, stepLabel, type Json } from "./jeux-logic";
import { sendReport } from "./jeux-report";
import { openRoom, type GameRoom } from "./jeux-rooms";
import { readSave, removeSave, usePlayer, writeSave } from "./jeux-saves";
import { arrivedFromInside } from "./jeux-shell";
import { Art, focusRing, homePath, primary } from "./jeux-ui";

/**
 * La fenêtre où l'on joue, DANS Rivendy : le jeu tourne dans un cadre fermé,
 * servi par jeux.rivendy.com, et nous parle par messages (le même fil que
 * l'application, web_game_module.dart ; décrit en tête de phare/ecran/hote.js).
 * Il ne reçoit ni jeton, ni identifiant, ni numéro : un prénom, sa partie, et
 * par où entrer. Tout ce qu'il envoie est vérifié ; l'inattendu est ignoré.
 *
 * Le bouton « retour » du navigateur est d'abord pour le jeu (il ferme, puis
 * met en pause) ; au suivant, on revient aux jeux.
 */

/** Sans « bonjour » du jeu au bout de ce temps, on le dit et on propose de réessayer. */
const LOAD_PATIENCE = 45_000;
/** Le jeu a ce temps pour répondre à « retour » : personne n'est jamais enfermé. */
const BACK_PATIENCE = 900;
const GUARD = "rvjEnJeu";

export function GamePlayer({ game }: { game: GameEntry }) {
  const player = usePlayer();
  // Le propriétaire de la partie est fixé à l'ouverture : changer de compte en
  // route ne déplace jamais une partie.
  if (!player.ready) return <Curtain game={game} onBack={null} />;
  return <Session key={player.scope} game={game} scope={player.scope} firstName={player.firstName} />;
}

/**
 * Une partie commencée sans compte, puis la personne se connecte : est-ce la
 * sienne ? L'appareil peut être celui de la famille, donc on demande.
 */
function Session({ game, scope, firstName }: { game: GameEntry; scope: string; firstName: string }) {
  const id = playIdOf(game);
  const [guest] = useState(() => {
    if (scope === "invite" || readSave(scope, id)) return null;
    const resume = readResume(readSave("invite", id)?.resume);
    return hasGame(resume) ? resume : null;
  });
  const [adopt, setAdopt] = useState<boolean | null>(guest ? null : false);
  if (adopt === null && guest) {
    return (
      <div className="fixed inset-0 z-[60] grid place-items-center bg-[#0A1A2E] p-6">
        <div className="w-full max-w-[420px] text-center">
          <Art src={`/jeux/phare/${guest.guardian}_joie.webp`} eager className="mx-auto w-40" />
          <h1 className="rvj-title mt-4 text-[24px] font-extrabold">Est-ce votre partie ?</h1>
          <p className="mt-2 text-[15.5px] text-[#B7C8DA]">
            Une partie a été commencée sur cet appareil, sans compte : {[guest.name, (stepLabel(guest) ?? guest.line).toLowerCase()].filter(Boolean).join(", ")}.
          </p>
          <button type="button" onClick={() => setAdopt(true)} className={cn(primary, "mt-6 h-[52px] w-full text-[17px]")}>Oui, je la reprends</button>
          <button type="button" onClick={() => setAdopt(false)} className={cn("mt-3 h-12 w-full rounded-[14px] text-[15.5px] font-bold text-[#DFF8FB] hover:bg-white/[0.06]", focusRing)}>Non, je commence la mienne</button>
        </div>
      </div>
    );
  }
  return <GameWindow game={game} host={GAME_HOSTS[id]} gameId={id} scope={scope} firstName={firstName} adopt={!!adopt} />;
}

type Shared = { url: string; file: File; text: string };

function GameWindow({ game, host, gameId, scope, firstName, adopt }: { game: GameEntry; host: GameHost; gameId: string; scope: string; firstName: string; adopt: boolean }) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const reported = useRef(false);
  const backTimer = useRef<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [full, setFull] = useState(false);
  const [shared, setShared] = useState<Shared | null>(null);
  const origin = new URL(host.address).origin;

  const say = useCallback((message: Json) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ pour: host.key, ...message }), origin);
  }, [host.key, origin]);

  // Revenir d'où l'on vient. Arrivé par un lien direct : à l'accueil des jeux.
  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    const guarded = !!(window.history.state as Json | null)?.[GUARD];
    if (arrivedFromInside()) window.history.go(guarded ? -2 : -1);
    else if (guarded) window.history.back(); // onPop finit le travail
    else router.replace(homePath);
  }, [router]);

  /** Notre propre bouton : le jeu range sa partie, puis on sort. */
  const quit = useCallback(() => {
    if (state !== "ready") return leave();
    say({ t: "pause" });
    window.setTimeout(leave, 250);
  }, [leave, say, state]);

  // ── Ce que dit le jeu ────────────────────────────────────────────────────
  useEffect(() => {
    const rooms = new Map<string, GameRoom>();
    const closeRooms = () => { rooms.forEach((r) => r.close()); rooms.clear(); };

    const present = () => {
      const guest = adopt ? readSave("invite", gameId) : null;
      say({
        t: "hote", v: 1, prenom: firstName, sauvegarde: readSave(scope, gameId)?.data ?? null, sons: true, salon: true,
        calme: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        ouvrir: game.within?.door ?? "jouer",
        signale: scope !== "invite", // une question signalée part au nom d'un compte
        ...(guest ? { copies: [{ id: "invite", sauvegarde: guest.data }] } : {}),
      });
    };

    /** Une fois par fenêtre : le jeu groupe, et garde ce qui n'est pas parti. */
    const onReport = async (m: Json) => {
      const message = reportMessage(game.title, m);
      if (!message) return;
      let ok = false;
      if (scope !== "invite" && !reported.current) {
        reported.current = true;
        ok = await sendReport(message).catch(() => false);
      }
      say({ t: "signale", ok });
    };

    const onRoom = (m: Json) => {
      const id = String(m.s ?? "");
      if (!id || id.length > 24) return;
      if (m.act === "ouvrir") {
        closeRooms(); // un jeu n'a qu'un salon à la fois
        const topic = roomTopic(host.key, m.code);
        if (topic) rooms.set(id, openRoom(topic, (message) => say({ t: "salon", s: id, m: message })));
      } else if (m.act === "dire") rooms.get(id)?.send(m.m);
      else if (m.act === "fermer") { rooms.get(id)?.close(); rooms.delete(id); }
    };

    const onShare = async (m: Json) => {
      const image = String(m.image ?? "");
      const text = String(m.texte ?? "").slice(0, 2000);
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 1_500_000) return;
      const bytes = Uint8Array.from(atob(image.slice(image.indexOf(",") + 1)), (c) => c.charCodeAt(0));
      const file = new File([bytes], `${gameId}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          return await navigator.share({ files: [file], text });
        } catch (e) {
          if ((e as DOMException).name === "AbortError") return; // la personne a changé d'avis
        }
      }
      setShared({ url: image, file, text });
    };

    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== origin || ev.source !== frame.current?.contentWindow) return;
      const m = readGameMessage(ev.data, host.key);
      if (!m) return;
      switch (m.t) {
        case "bonjour":
          present();
          setState("ready");
          window.dispatchEvent(new CustomEvent(MEDIA_PLAY_EVENT, { detail: "jeu" })); // la musique et la radio se taisent
          frame.current?.focus();
          break;
        case "sauver":
          if (!isObject(m.donnees)) break;
          if (writeSave(scope, gameId, m.donnees, isObject(m.resume) ? m.resume : {}) && Array.isArray(m.reuni) && m.reuni.includes("invite") && scope !== "invite") removeSave("invite", gameId);
          break;
        case "quitter":
          leave();
          break;
        case "retour":
          if (backTimer.current) window.clearTimeout(backTimer.current);
          backTimer.current = null;
          if (m.fait === true) guard();
          else leave();
          break;
        case "partager":
          void onShare(m);
          break;
        case "signaler":
          void onReport(m);
          break;
        case "salon":
          onRoom(m);
          break;
      }
    };
    window.addEventListener("message", onMessage);
    return () => { window.removeEventListener("message", onMessage); closeRooms(); };
  }, [adopt, firstName, game, gameId, host.key, leave, origin, say, scope]);

  // ── Le bouton « retour » du navigateur ───────────────────────────────────
  useEffect(() => {
    if (state !== "ready") return;
    guard();
    const onPop = () => {
      if (leaving.current) {
        if (!arrivedFromInside()) router.replace(homePath);
        return;
      }
      say({ t: "retour" });
      backTimer.current ??= window.setTimeout(leave, BACK_PATIENCE);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [leave, router, say, state]);

  // ── L'écran ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setState("failed"), LOAD_PATIENCE);
    return () => window.clearTimeout(timer);
  }, [state, attempt]);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("fullscreenchange", onFull); };
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void wrap.current?.requestFullscreen().catch(() => {});
  };
  const retry = () => { setState("loading"); setAttempt((n) => n + 1); };

  return (
    <div ref={wrap} className="rvj-window fixed inset-0 z-[60] flex flex-col bg-[#060F1C]">
      <Art src={game.banner} eager className="rvj-behind pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl" />
      {/* Ordinateur et tablette : une barre à nous. Téléphone : le jeu a tout l'écran, et son propre bouton pour sortir. */}
      <div className="rvj-bar relative z-10 h-14 shrink-0 items-center gap-3 px-4">
        <button type="button" onClick={quit} className={cn("flex h-11 items-center gap-1 rounded-full pl-2 pr-4 text-[14.5px] font-bold text-[#DFF8FB] hover:bg-white/10", focusRing)}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
          Rivendy Jeux
        </button>
        <h1 className="rvj-title min-w-0 flex-1 truncate text-center text-[16px] font-extrabold">{game.title}</h1>
        <button type="button" onClick={toggleFull} className={cn("flex h-11 w-[136px] items-center justify-end gap-2 rounded-full pr-3 text-[14px] font-semibold text-[#DFF8FB] hover:bg-white/10", focusRing)}>
          {full ? <Shrink className="h-[18px] w-[18px]" aria-hidden /> : <Expand className="h-[18px] w-[18px]" aria-hidden />}
          {full ? "Réduire" : "Plein écran"}
        </button>
      </div>
      <div className="rvj-stage relative min-h-0 flex-1">
        <div className="rvj-frame relative overflow-hidden bg-[#0A1830]">
          <iframe key={attempt} ref={frame} src={host.address} title={game.title} className="h-full w-full border-0"
            allow="autoplay; fullscreen; screen-wake-lock; clipboard-write; web-share; vibrate" sandbox="allow-scripts allow-same-origin" />
          {state !== "ready" && <Curtain game={game} failed={state === "failed"} onBack={leave} onRetry={retry} inside />}
        </div>
      </div>
      {shared && <ShareSheet shared={shared} onClose={() => setShared(null)} />}
    </div>
  );
}

/** Une marche de plus dans l'historique : le prochain « retour » est pour le jeu. */
function guard() {
  const s = (window.history.state ?? {}) as Json;
  if (!s[GUARD]) window.history.pushState({ ...s, [GUARD]: true }, "");
}

/** Le rideau, pendant que le jeu se prépare. */
function Curtain({ game, failed, onBack, onRetry, inside }: { game: GameEntry; failed?: boolean; onBack: (() => void) | null; onRetry?: () => void; inside?: boolean }) {
  return (
    <div className={cn("z-20 flex flex-col items-center justify-center bg-[#0A1A2E] p-6 text-center", inside ? "absolute inset-0" : "fixed inset-0 z-[60]")} role="status">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Revenir aux jeux" className={cn("absolute left-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-white/10", focusRing)}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
      )}
      <Art src={game.cover} eager className={cn("w-40 rounded-[28px] shadow-[0_18px_40px_rgba(2,8,16,.6)]", !failed && "rvj-breathe")} />
      {failed ? (
        <>
          <WifiOff className="mt-6 h-7 w-7 text-[#FFB3A1]" aria-hidden />
          <p className="rvj-title mt-2 text-[20px] font-extrabold">Le jeu n’a pas pu s’ouvrir</p>
          <p className="mt-1 max-w-[300px] text-[15px] text-[#B7C8DA]">Vérifiez votre connexion, puis réessayez. Votre partie est en sécurité.</p>
          <button type="button" onClick={onRetry} className={cn(primary, "mt-5 h-12 px-6 text-[16px]")}><RefreshCw className="h-[18px] w-[18px]" aria-hidden />Réessayer</button>
        </>
      ) : (
        <>
          <p className="rvj-title mt-6 text-[20px] font-extrabold">{game.title}</p>
          <p className="mt-1 text-[15px] text-[#B7C8DA]">Le jeu s’ouvre…</p>
          <p className="mt-6 text-[13px] text-[#8EA4BC]">By Fortixa #quedubon</p>
        </>
      )}
    </div>
  );
}

/** L'image du jeu à envoyer, quand l'appareil n'a pas de menu de partage. */
function ShareSheet({ shared, onClose }: { shared: Shared; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shared.text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Envoyer votre carte" className="absolute inset-0 z-30 grid place-items-center bg-[#040B14]/80 p-5">
      <div className="relative max-h-full w-full max-w-[380px] overflow-y-auto rounded-[28px] bg-[#10263F] p-5">
        <button type="button" onClick={onClose} aria-label="Fermer" className={cn("absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-[#061222]/75", focusRing)}><X className="h-5 w-5" aria-hidden /></button>
        <h2 className="rvj-title mb-4 text-[20px] font-extrabold">Votre carte</h2>
        <Art src={shared.url} alt="Votre carte du jeu" eager className="mx-auto max-h-[52dvh] w-auto rounded-[18px]" />
        <a href={shared.url} download={shared.file.name} className={cn(primary, "mt-4 h-12 w-full text-[16px]")}><Download className="h-[18px] w-[18px]" aria-hidden />Enregistrer l’image</a>
        {shared.text && (
          <button type="button" onClick={() => void copy()} className={cn("mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-[#26C6DA]/50 text-[15.5px] font-bold text-[#DFF8FB] hover:bg-white/[0.04]", focusRing)}>
            <Copy className="h-[18px] w-[18px]" aria-hidden />
            {copied ? "Message copié" : "Copier le message"}
          </button>
        )}
      </div>
    </div>
  );
}
