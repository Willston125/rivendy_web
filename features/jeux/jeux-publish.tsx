"use client";

import { forwardRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, FileArchive, Globe, Loader2, Store, X } from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import { SUPPORT_REQUEST_ERRORS } from "@/features/help/support-request-form";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import { publishMessage, publishProblem, type GameHome } from "./jeux-logic";
import { focusRing, primary } from "./jeux-ui";

/**
 * « Publier un jeu » : la demande arrive dans « Demandes d'aide » du dashboard,
 * la réponse dans les notifications (même chemin et même message que
 * l'application, aucune table nouvelle). Rien n'est mis en ligne tout seul.
 */
const HOMES: { id: GameHome; icon: typeof Globe; title: string; detail: string; head: string; lead: string }[] = [
  { id: "googlePlay", icon: Store, title: "Il est sur Google Play", detail: "Donnez son lien : les joueurs l’installent en un geste", head: "Le lien de votre jeu", lead: "Les joueurs l’installeront depuis Google Play, en un geste." },
  { id: "web", icon: Globe, title: "Il se joue dans un navigateur", detail: "Il peut s’ouvrir dans Rivendy, sans rien installer", head: "Votre jeu dans Rivendy", lead: "S’il plaît, il sera gardé chez nous et s’ouvrira en plein écran, sans rien installer." },
  { id: "apk", icon: FileArchive, title: "J’ai seulement un fichier APK", detail: "On vous aide à le mettre sur Google Play", head: "Le mettre sur Google Play", lead: "On vous guide étape par étape, on cherche vos 12 testeurs avec vous, ou l’on voit s’il peut se jouer ici." },
];
const field = "w-full rounded-[14px] border border-[#223E5C] bg-[#0A1A2E] px-3.5 py-3 text-[15px] text-[#F3F8FC] placeholder:text-[#8EA4BC] focus:border-[#26C6DA] focus:outline-none";

export const PublishDialog = forwardRef<HTMLDialogElement>(function PublishDialog(_props, ref) {
  const { user } = useAuth();
  const [home, setHome] = useState<GameHome | null>(null);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [promised, setPromised] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const chosen = HOMES.find((h) => h.id === home);

  async function send() {
    if (!home || state === "sending") return;
    const request = { home, name, link, note };
    const problem = publishProblem(request) ?? (promised ? null : "Cochez votre promesse pour continuer.");
    setError(problem ?? "");
    if (problem) return;
    setState("sending");
    const { data, error: rpcError } = await supabase.rpc("create_support_request", {
      p_topic: "other", p_message: publishMessage(request), p_order_ref: null, p_seller_id: null, p_source: "web",
    });
    const res = data as { success?: boolean; error?: string } | null;
    if (rpcError || !res?.success) {
      setState("idle");
      setError(SUPPORT_REQUEST_ERRORS[res?.error ?? ""] ?? "La demande n’a pas pu être envoyée. Réessayez dans un moment.");
      return;
    }
    setState("sent");
  }

  return (
    <dialog ref={ref} aria-label="Publier sur Rivendy Jeux" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onClose={() => { if (state === "sent") { setHome(null); setName(""); setLink(""); setNote(""); setPromised(false); setState("idle"); } }}
      className="rvj-sheet m-auto w-[min(520px,calc(100vw-2rem))] rounded-[28px] bg-[#10263F] p-0 text-[#F3F8FC] backdrop:bg-[#040B14]/75">
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start gap-2">
          {chosen && state !== "sent" && (
            <button type="button" onClick={() => { setHome(null); setError(""); }} aria-label="Revenir au choix" className={cn("-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/[0.06]", focusRing)}>
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="rvj-title text-[22px] font-extrabold leading-tight">{state === "sent" ? "C’est envoyé" : chosen?.head ?? "Publier sur Rivendy Jeux"}</h2>
            {state !== "sent" && <p className="mt-1 text-[14.5px] text-[#B7C8DA]">{chosen?.lead ?? "Dites-nous où vit votre jeu, on s’occupe du reste avec vous."}</p>}
          </div>
          <button type="button" onClick={(e) => e.currentTarget.closest("dialog")?.close()} aria-label="Fermer" className={cn("-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/[0.06]", focusRing)}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {state === "sent" ? (
          <p className="flex gap-3 text-[15px] text-[#B7C8DA]"><CheckCircle2 className="h-6 w-6 shrink-0 text-[#26C6DA]" aria-hidden />Notre équipe regarde votre jeu. Vous recevrez sa réponse dans vos notifications.</p>
        ) : !chosen ? (
          <ul className="space-y-2.5">
            {HOMES.map(({ id, icon: Icon, title, detail }) => (
              <li key={id}>
                <button type="button" onClick={() => setHome(id)} className={cn("flex w-full items-center gap-3.5 rounded-2xl bg-[#17324F] p-4 text-left transition hover:bg-[#1D3D5F]", focusRing)}>
                  <Icon className="h-6 w-6 shrink-0 text-[#26C6DA]" aria-hidden />
                  <span><span className="rvj-title block text-[16px] font-extrabold">{title}</span><span className="text-[13.5px] text-[#B7C8DA]">{detail}</span></span>
                </button>
              </li>
            ))}
          </ul>
        ) : !user ? (
          <div className="text-center">
            <p className="mb-4 text-[15px] text-[#B7C8DA]">Connectez-vous pour publier un jeu. La réponse de l’équipe arrive dans vos notifications.</p>
            <Link href="/auth/login?next=%2Fjeux" className={cn(primary, "h-12 px-6 text-[16px]")}>Se connecter</Link>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-3.5">
            <label className="block"><span className="mb-1.5 block text-[13.5px] font-semibold text-[#B7C8DA]">Le nom du jeu</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={field} /></label>
            {home !== "apk" && (
              <label className="block"><span className="mb-1.5 block text-[13.5px] font-semibold text-[#B7C8DA]">Son lien</span>
                <input value={link} onChange={(e) => setLink(e.target.value)} type="url" inputMode="url" maxLength={300} className={field}
                  placeholder={home === "googlePlay" ? "https://play.google.com/store/apps/details?id=…" : "https://…"} /></label>
            )}
            <label className="block"><span className="mb-1.5 block text-[13.5px] font-semibold text-[#B7C8DA]">{home === "apk" ? "Où en êtes-vous ?" : "Un mot pour l’équipe (facultatif)"}</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1200} rows={3} className={cn(field, "resize-none")} /></label>
            <label className="flex gap-3 text-[14px] text-[#B7C8DA]">
              <input type="checkbox" checked={promised} onChange={(e) => setPromised(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#26C6DA]" />
              Le jeu, ses images et sa musique sont à moi. Pas d’argent à parier, pas de haine, rien pour adultes.
            </label>
            {error && <p role="alert" className="text-[14px] font-semibold text-[#FFB3A1]">{error}</p>}
            <button type="submit" disabled={state === "sending"} className={cn(primary, "h-12 w-full text-[16px] disabled:opacity-60")}>
              {state === "sending" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {state === "sending" ? "Envoi…" : home === "apk" ? "Demander de l’aide" : "Envoyer à Rivendy"}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
});
