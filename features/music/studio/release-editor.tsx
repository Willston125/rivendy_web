"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronUp, Circle, Clock, Globe2, ImagePlus, Loader2,
  MoreVertical, PenLine, Plus, Search, Upload, UserPlus, UserRound, WifiOff, X,
} from "lucide-react";
import { DialogShell } from "@/components/ui/dialog-shell";
import { useAuth } from "@/features/auth/auth-provider";
import { artistStatusOf } from "@/features/play/clips/clips-logic";
import { useDialogs } from "@/features/ui/dialogs";
import { cropToAspect } from "@/services/image-upload";
import { cn } from "@/lib/utils/cn";
import { fetchGenres, type MusicGenre } from "../music-api";
import { releaseKindLabel, releaseState, type ReleaseState } from "../music-logic";
import { loginHref } from "../music-pending";
import { Cover, EmptyState, ListSkeleton, primaryButton, secondaryButton } from "../music-ui";
import {
  deleteRelease, deleteTrack, fetchMyArtist, fetchOrigins, fetchStudioRelease, reorderTracks, saveRelease, saveRights, saveTrack,
  saveTrackTexts, searchArtists, StudioError, submitRelease, uploadCover, withdrawRelease, type MyArtist, type StudioRelease,
  type StudioTrack,
} from "./studio-api";
import {
  fileProblem, guestsProblem, initialGuests, isEditable, isoDay, kindRule, megabytesLabel, originGroups, STUDIO, STUDIO_KINDS,
  submitChecklist, submitProblem, titleFromFile, trackHasFile, trackStatusLabel, tracksFor, type Origin, type StudioGuest,
} from "./studio-logic";
import { ARTIST_SPACE, releaseEditPath, STUDIO_PATH } from "./studio-paths";
import { ReleaseStateChip } from "./studio-releases";
import { enqueueUploads, forgetUploads, onUploadSettled, retryUpload, useStudioUploads, type UploadItem } from "./upload-manager";

const field = "w-full rounded-2xl border border-rvm-line bg-rvm-field px-3.5 text-base text-rvm-text outline-none transition placeholder:text-rvm-muted focus:border-rvm-ink-accent focus:bg-rvm-surface disabled:bg-rvm-raised disabled:text-rvm-soft";
const label = "text-[13px] font-bold text-rvm-soft";
const card = "rounded-[22px] border border-rvm-line bg-rvm-surface p-4 @2xl:p-5";
const AUDIO_ACCEPT = ".mp3,.m4a,.wav,.flac,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/flac";

type Picked = { blob: Blob; url: string };

function errorText(e: unknown): string {
  return e instanceof StudioError ? e.message : "Une erreur est survenue, réessayez.";
}

/**
 * Éditeur de sortie du studio (lot 2, 2026-11-11, canevas validé) : l'écran
 * de l'app (musique_release_editor_screen.dart) — type, pochette carrée,
 * titre, featuring, présentation, genre, origine, date, contenu explicite ;
 * titres (fichiers MP3, M4A, WAV ou FLAC envoyés tels quels au stockage et
 * préparés par Rivendy) ; attestation des droits ; envoi à Rivendy. En
 * vérification ou en ligne, la sortie se lit sans se modifier. En plus de
 * l'app : la liste « Avant l'envoi » montre d'un coup tout ce qui manque.
 */
export function ReleaseEditor({ releaseId }: { releaseId: string }) {
  const isNew = releaseId === "nouvelle";
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const dialogs = useDialogs();
  const ids = useId();

  const [artist, setArtist] = useState<MyArtist | null>(null);
  const [genres, setGenres] = useState<MusicGenre[]>([]);
  const [origins, setOrigins] = useState<Origin[]>([]);
  const [release, setRelease] = useState<StudioRelease | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "failed" | "missing">("loading");

  const [kind, setKind] = useState<string>("single");
  const [title, setTitle] = useState("");
  const [featuring, setFeaturing] = useState("");
  const [description, setDescription] = useState("");
  const [genreId, setGenreId] = useState("");
  const [islandId, setIslandId] = useState("");
  const [date, setDate] = useState("");
  const [explicit, setExplicit] = useState(false);
  // Audit 23, lot M2 : label et ligne ℗.
  const [labelName, setLabelName] = useState("");
  const [pLine, setPLine] = useState("");
  const [cover, setCover] = useState<Picked | null>(null);
  const [attested, setAttested] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [editTrack, setEditTrack] = useState<StudioTrack | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Date de sortie : jusqu'à un an d'avance, comme l'app.
  const [maxDate] = useState(() => {
    const d = new Date();
    return isoDay(new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()));
  });
  const coverInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const replaceFor = useRef<StudioTrack | null>(null);

  const allUploads = useStudioUploads();
  const uploads = useMemo(() => {
    const map = new Map<string, UploadItem>();
    for (const u of allUploads) if (u.releaseId === release?.id) map.set(u.trackId, u);
    return map;
  }, [allUploads, release?.id]);
  const sending = [...uploads.values()].some((u) => u.status === "queued" || u.status === "uploading");

  // Chargement : compte artiste, genres, origines et la sortie (sauf nouvelle).
  useEffect(() => {
    if (!user) return;
    let alive = true;
    setPhase("loading");
    Promise.all([
      fetchMyArtist(user.id),
      fetchGenres().catch(() => [] as MusicGenre[]),
      fetchOrigins().catch(() => [] as Origin[]),
      isNew ? Promise.resolve(null) : fetchStudioRelease(releaseId),
    ]).then(([a, g, o, r]) => {
      if (!alive) return;
      setArtist(a);
      setGenres(g);
      setOrigins(o);
      if (r) {
        setRelease(r);
        setKind(r.kind);
        setTitle(r.title);
        setFeaturing(r.featuring ?? "");
        setDescription(r.description ?? "");
        setGenreId(r.genre_id ?? "");
        setIslandId(r.island_id ?? "");
        setDate(r.release_date ?? "");
        setExplicit(r.explicit);
        setLabelName(r.label_name ?? "");
        setPLine(r.p_line ?? "");
      } else if (isNew) {
        // Nouvelle sortie : l'origine de l'artiste par défaut (modifiable), comme l'app.
        setIslandId(a?.island_id ?? "");
      }
      setPhase(!isNew && !r ? "missing" : "ready");
    }, () => { if (alive) setPhase("failed"); });
    return () => { alive = false; };
  }, [user, releaseId, isNew, attempt]);

  // Un envoi terminé : on relit la sortie (état du fichier vu par le serveur).
  const releaseKey = release?.id ?? null;
  useEffect(() => {
    if (!releaseKey) return;
    return onUploadSettled((item) => {
      if (item.releaseId !== releaseKey) return;
      if (item.status === "done") dialogs.notify("Titre envoyé : son volume et son extrait seront préparés à l’envoi de la sortie.", "success");
      fetchStudioRelease(releaseKey).then((fresh) => {
        if (fresh) setRelease(fresh);
        if (item.status === "done") forgetUploads([item.trackId]);
      }, () => { /* la ligne garde l'état de l'envoi ; « Réessayer » relira */ });
    });
  }, [releaseKey, dialogs]);

  useEffect(() => () => { if (cover) URL.revokeObjectURL(cover.url); }, [cover]);

  async function reload(): Promise<StudioRelease | null> {
    const id = release?.id;
    if (!id) return null;
    try {
      const fresh = await fetchStudioRelease(id);
      if (fresh) setRelease(fresh);
      return fresh;
    } catch {
      dialogs.notify("La sortie n’a pas pu être rechargée. Vérifiez votre connexion.", "error");
      return null;
    }
  }

  const state: ReleaseState = release ? releaseState(release.status, release.review_status) : "draft";
  const editable = !release || isEditable(state);
  const tracks = release?.music_tracks ?? [];
  const limit = tracksFor(release?.kind ?? kind);

  // ── Informations ──────────────────────────────────────────────────────────

  async function pickCover(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const blob = await cropToAspect(file, 1);
      setCover({ blob, url: URL.createObjectURL(blob) });
    } catch {
      dialogs.notify("Cette image ne peut pas être lue. Choisissez une image JPEG ou PNG.", "error");
    }
  }

  async function saveInfo(quiet = false): Promise<StudioRelease | null> {
    if (!artist) return null;
    const t = title.trim();
    if (t.length < 1 || t.length > STUDIO.titleMax) {
      setProblem(`Le titre doit faire de 1 à ${STUDIO.titleMax} caractères.`);
      return null;
    }
    setSaving(true);
    setProblem(null);
    try {
      const coverUrl = cover ? await uploadCover(artist.id, cover.blob) : release?.cover_url ?? null;
      const id = await saveRelease({
        id: release?.id ?? null, kind, title: t, featuring, description, coverUrl,
        genreId: genreId || null, islandId: islandId || null, releaseDate: date ? new Date(`${date}T12:00:00`) : null, explicit,
      });
      // Lot M2 : label et ℗ par leur propre fonction (la signature de music_artist_release_save ne change pas).
      await saveRights(id, labelName, pLine);
      if (!release) {
        dialogs.notify("Sortie créée : ajoutez maintenant vos titres.", "success");
        router.replace(releaseEditPath(id));
        return null;
      }
      const fresh = await fetchStudioRelease(id);
      setCover(null);
      if (fresh) setRelease(fresh);
      if (!quiet) dialogs.notify("Sortie enregistrée.", "success");
      return fresh;
    } catch (e) {
      setProblem(errorText(e));
      return null;
    } finally {
      setSaving(false);
    }
  }

  /** Lot M2 : label et ℗ d'une sortie qui n'est plus un brouillon (le reste est figé). */
  async function saveRightsOnly() {
    if (!release) return;
    setSaving(true);
    setProblem(null);
    try {
      await saveRights(release.id, labelName, pLine);
      await reload();
      dialogs.notify("Label et ligne ℗ enregistrés.", "success");
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  // ── Titres ────────────────────────────────────────────────────────────────

  async function addTracks(files: File[]) {
    let r = release;
    if (!r || files.length === 0) return;
    // Le nombre de titres permis dépend du type : un type changé s'enregistre d'abord.
    if (kind !== r.kind) {
      r = await saveInfo(true);
      if (!r) return;
    }
    const room = tracksFor(r.kind) - r.music_tracks.length;
    if (room <= 0) {
      dialogs.notify(`Un ${releaseKindLabel(r.kind).toLowerCase()} contient ${tracksFor(r.kind)} titres au plus.`, "error");
      return;
    }
    for (const f of files) {
      const p = fileProblem(f.name, f.size);
      if (p) { dialogs.notify(p, "error"); return; }
    }
    if (files.length > room) dialogs.notify(`Il reste de la place pour ${room} titre${room > 1 ? "s" : ""} : les premiers seulement sont ajoutés.`);
    const chosen = files.slice(0, room);
    setSaving(true);
    const queue: Array<{ trackId: string; releaseId: string; file: File }> = [];
    try {
      for (const f of chosen) {
        const trackId = await saveTrack({ id: null, releaseId: r.id, title: titleFromFile(f.name), featuring: "", explicit: false, allowShorts: true });
        queue.push({ trackId, releaseId: r.id, file: f });
      }
    } catch (e) {
      dialogs.notify(errorText(e), "error");
    } finally {
      setSaving(false);
    }
    if (queue.length === 0) return;
    await reload();
    enqueueUploads(queue);
    dialogs.notify(queue.length === 1 ? "Envoi du titre en cours." : `Envoi de ${queue.length} titres en cours.`);
  }

  function onAudioPicked(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const target = replaceFor.current;
    replaceFor.current = null;
    if (target) {
      const f = files[0];
      if (!f || !release) return;
      const p = fileProblem(f.name, f.size);
      if (p) { dialogs.notify(p, "error"); return; }
      enqueueUploads([{ trackId: target.id, releaseId: release.id, file: f }]);
      return;
    }
    void addTracks(files);
  }

  function chooseFiles(target: StudioTrack | null) {
    replaceFor.current = target;
    if (audioInput.current) audioInput.current.multiple = target === null;
    audioInput.current?.click();
  }

  function onDrop(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault();
    setDragOver(false);
    if (!editable) return;
    void addTracks(Array.from(e.dataTransfer.files ?? []));
  }

  async function move(index: number, delta: -1 | 1) {
    if (!release) return;
    const list = [...release.music_tracks];
    const to = index + delta;
    if (to < 0 || to >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(to, 0, moved);
    setRelease({ ...release, music_tracks: list });
    const ok = await reorderTracks(release.id, list.map((t) => t.id));
    if (!ok) dialogs.notify("L’ordre n’a pas pu être enregistré.", "error");
    await reload();
  }

  async function removeTrack(t: StudioTrack) {
    const ok = await dialogs.confirm({
      title: `Retirer « ${t.title} » ?`, message: "Le titre et son fichier sont retirés de la sortie.", confirmLabel: "Retirer", danger: true,
    });
    if (!ok) return;
    if (await deleteTrack(t.id)) {
      forgetUploads([t.id]);
      await reload();
    } else {
      dialogs.notify("Le titre n’a pas pu être retiré.", "error");
    }
  }

  async function saveTrackDetails(t: StudioTrack, v: TrackValues): Promise<string | null> {
    if (!release) return "La sortie n’est pas chargée.";
    try {
      // Brouillon : titre, contenu explicite et Shorts ; la ligne « feat. » d'avant
      // est renvoyée telle quelle, la base la recalcule depuis les invités.
      if (editable) {
        await saveTrack({ id: t.id, releaseId: release.id, title: v.title, featuring: t.featuring ?? "", explicit: v.explicit, allowShorts: v.allowShorts });
      }
      await saveTrackTexts({ trackId: t.id, guests: v.guests, lyrics: v.lyrics, authors: v.authors, composers: v.composers, producers: v.producers });
      await reload();
      dialogs.notify("Titre enregistré.", "success");
      return null;
    } catch (e) {
      return errorText(e);
    }
  }

  // ── Envoi, retrait, suppression ───────────────────────────────────────────

  const checks = {
    kind: release?.kind ?? kind,
    hasCover: !!(cover || release?.cover_url),
    hasGenre: !!genreId,
    tracks: tracks.map((t) => ({ hasFile: trackHasFile(t.audio_status) })),
    attested,
  };
  const checklist = submitChecklist(checks);
  const blocker = submitProblem({ state, ...checks });

  async function submit() {
    const fresh = await saveInfo(true);
    if (!fresh) return;
    const p = submitProblem({
      state: releaseState(fresh.status, fresh.review_status),
      hasCover: !!fresh.cover_url,
      hasGenre: !!fresh.genre_id,
      tracks: fresh.music_tracks.map((t) => ({ hasFile: trackHasFile(t.audio_status) })),
      attested,
    });
    if (p) { setProblem(p); return; }
    setSaving(true);
    try {
      await submitRelease(fresh.id);
      await reload();
      setAttested(false);
      dialogs.notify("Envoyée : le son est préparé automatiquement, votre sortie sera en ligne dans quelques minutes. Vous serez prévenu par une notification.", "success");
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function withdraw() {
    if (!release) return;
    const published = state === "published";
    const ok = await dialogs.confirm({
      title: published ? "Retirer de Rivendy Musique ?" : release.publish_when_ready ? "Annuler l’envoi ?" : "Retirer de la vérification ?",
      message: published
        ? "La sortie n’est plus écoutable. Pour la remettre en ligne, il faudra contacter Rivendy."
        : "La sortie redevient un brouillon modifiable ; renvoyez-la quand elle est prête.",
      confirmLabel: "Retirer",
      danger: published,
      focusCancel: !published,
    });
    if (!ok) return;
    try {
      await withdrawRelease(release.id);
      await reload();
    } catch (e) {
      dialogs.notify(errorText(e), "error");
    }
  }

  async function removeDraft() {
    if (!release) return;
    const ok = await dialogs.confirm({ title: "Supprimer ce brouillon ?", message: "La sortie et ses titres sont supprimés.", confirmLabel: "Supprimer", danger: true });
    if (!ok) return;
    if (await deleteRelease(release.id)) {
      forgetUploads(release.music_tracks.map((t) => t.id));
      router.push(STUDIO_PATH);
    } else {
      dialogs.notify("Ce brouillon ne peut pas être supprimé.", "error");
    }
  }

  // ── Écran ─────────────────────────────────────────────────────────────────

  if (authLoading || (user && phase === "loading")) return <div className="px-4 pt-8 @2xl:px-8"><ListSkeleton rows={6} /></div>;
  if (!user) {
    return (
      <div className="px-4 pt-8 @2xl:px-8">
        <EmptyState title="Connectez-vous à votre compte Rivendy" text="Le même compte sert sur le site et dans l’application."
          action={<Link href={loginHref(isNew ? "/music/studio/nouvelle" : releaseEditPath(releaseId))} prefetch={false} className={primaryButton}>Se connecter</Link>} />
      </div>
    );
  }
  if (phase === "failed") {
    return (
      <div className="px-4 pt-8 @2xl:px-8">
        <EmptyState title="La sortie n’a pas pu être chargée." text="Vérifiez votre connexion, puis réessayez."
          action={<button type="button" onClick={() => setAttempt((n) => n + 1)} className={secondaryButton}>Réessayer</button>} />
      </div>
    );
  }
  if (artistStatusOf(artist?.status) !== "approved" || artist?.music_enabled === false) {
    return (
      <div className="px-4 pt-8 @2xl:px-8">
        <EmptyState title="La publication est réservée aux artistes vérifiés par Rivendy."
          action={<Link href={ARTIST_SPACE} className={primaryButton}>Mon espace artiste</Link>} />
      </div>
    );
  }
  if (phase === "missing") {
    return (
      <div className="px-4 pt-8 @2xl:px-8">
        <EmptyState title="Cette sortie n’existe plus." action={<Link href={STUDIO_PATH} className={primaryButton}>Mes sorties</Link>} />
      </div>
    );
  }

  const coverSrc = cover?.url ?? release?.cover_url ?? null;
  const genreName = genres.find((g) => g.id === genreId)?.name;

  return (
    <div className="px-4 pb-12 pt-5 @2xl:px-8">
      <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-bold text-rvm-muted">
        <Link href={ARTIST_SPACE} className="text-rvm-ink-accent hover:underline">Espace artiste</Link>
        <span aria-hidden>›</span>
        <Link href={STUDIO_PATH} className="inline-flex items-center gap-1 text-rvm-ink-accent hover:underline">
          <ChevronLeft className="h-4 w-4 @2xl:hidden" aria-hidden /> Mes sorties
        </Link>
      </nav>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="min-w-0 font-rvm-display text-[26px] font-black leading-tight tracking-tight @2xl:text-4xl">
          {release ? release.title || "Sans titre" : "Nouvelle sortie"}
        </h1>
        {release ? <ReleaseStateChip state={state} preparing={release.publish_when_ready} className="h-7 text-[12.5px]" /> : null}
        {release && editable && !release.published_at ? (
          <button type="button" onClick={() => void removeDraft()} className="ml-auto h-10 rounded-full px-3 text-sm font-bold text-red-700 hover:bg-red-50">
            Supprimer ce brouillon
          </button>
        ) : null}
      </div>

      {release ? <StateBanner state={state} reason={release.review_reason} preparing={release.publish_when_ready} /> : null}

      <div className="mt-5 grid items-start gap-5 @4xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* ── Pochette et informations ── */}
        <section aria-label="Informations de la sortie" className={cn(card, "flex flex-col gap-4")}>
          <div className="relative mx-auto w-full max-w-[300px]">
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-rvm-raised">
              {coverSrc ? (
                <Image src={coverSrc} alt="Pochette de la sortie" fill sizes="300px" className="object-cover" />
              ) : (
                <button type="button" disabled={!editable} onClick={() => coverInput.current?.click()}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-rvm-soft">
                  <ImagePlus className="h-9 w-9 text-rvm-ink-accent" aria-hidden />
                  <span className="text-sm font-semibold">Pochette carrée</span>
                </button>
              )}
            </div>
            {editable && coverSrc ? (
              <button type="button" onClick={() => coverInput.current?.click()}
                className="absolute bottom-2.5 right-2.5 flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[13px] font-bold text-rvm-text shadow">
                <ImagePlus className="h-4 w-4" aria-hidden /> Changer la pochette
              </button>
            ) : null}
            <input ref={coverInput} type="file" accept="image/*" className="hidden" onChange={(e) => void pickCover(e)} />
          </div>

          <fieldset disabled={!editable} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className={label}>Type</span>
              <div role="radiogroup" aria-label="Type de sortie" className="grid grid-cols-3 gap-1.5">
                {STUDIO_KINDS.map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                    className={cn("h-10 rounded-full text-sm font-bold transition",
                      kind === k ? "bg-rvm-text text-white" : "border border-rvm-line bg-rvm-surface text-rvm-text hover:border-rvm-ink-accent")}>
                    {releaseKindLabel(k)} · {tracksFor(k)}
                  </button>
                ))}
              </div>
              <span className="text-[12.5px] font-semibold text-rvm-ink-accent">{kindRule(kind)}</span>
            </div>
            <Field id={`${ids}-title`} label="Titre de la sortie">
              <input id={`${ids}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={STUDIO.titleMax}
                autoComplete="off" className={cn(field, "h-12")} />
            </Field>
            <Field id={`${ids}-feat`} label="Featuring (facultatif)">
              <input id={`${ids}-feat`} value={featuring} onChange={(e) => setFeaturing(e.target.value)} maxLength={STUDIO.featuringMax}
                autoComplete="off" placeholder="Artistes invités" className={cn(field, "h-12")} />
            </Field>
            <Field id={`${ids}-desc`} label="Présentation (facultatif)">
              <textarea id={`${ids}-desc`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={STUDIO.descriptionMax}
                rows={3} placeholder="Quelques mots sur cette sortie." className={cn(field, "min-h-[88px] resize-y py-3 leading-relaxed")} />
            </Field>
            <Field id={`${ids}-genre`} label="Genre">
              <select id={`${ids}-genre`} value={genreId} onChange={(e) => setGenreId(e.target.value)} className={cn(field, "h-12 appearance-auto pr-2")}>
                <option value="">{genreName ? genreName : "Choisir un genre"}</option>
                {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </Field>
            <Field id={`${ids}-origin`} label={<span className="inline-flex items-center gap-1.5"><Globe2 className="h-4 w-4 text-rvm-ink-accent" aria-hidden /> Origine (facultatif)</span>}>
              <select id={`${ids}-origin`} value={islandId} onChange={(e) => setIslandId(e.target.value)} className={cn(field, "h-12 appearance-auto pr-2")}>
                <option value="">Aucune</option>
                {originGroups(origins).map((g) => (
                  <optgroup key={g.country.id} label={g.country.name}>
                    <option value={g.country.id}>{g.country.name}{g.children.length ? " (tout le pays)" : ""}</option>
                    {g.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field id={`${ids}-date`} label={<span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-rvm-ink-accent" aria-hidden /> Date de sortie</span>}
              hint={date ? undefined : "Dès l’envoi, si vous ne choisissez pas de date."}>
              <input id={`${ids}-date`} type="date" value={date} min="1950-01-01" max={maxDate} onChange={(e) => setDate(e.target.value)} className={cn(field, "h-12")} />
            </Field>
            <label className="flex min-h-12 cursor-pointer items-center gap-3">
              <span className="flex-1 text-[15px] font-semibold">Contenu explicite</span>
              <input type="checkbox" role="switch" checked={explicit} onChange={(e) => setExplicit(e.target.checked)}
                className="h-6 w-6 shrink-0 cursor-pointer accent-[#0B7A6E]" />
            </label>
          </fieldset>
          {/* Lot M2 : label et ℗, modifiables tant que la sortie n'est pas retirée. */}
          <fieldset disabled={state === "archived"} className="flex flex-col gap-4">
            <Field id={`${ids}-label`} label="Label (facultatif)">
              <input id={`${ids}-label`} value={labelName} onChange={(e) => setLabelName(e.target.value)} maxLength={STUDIO.rightsMax}
                autoComplete="off" className={cn(field, "h-12")} />
            </Field>
            <Field id={`${ids}-pline`} label="Ligne ℗ (facultatif)"
              hint={`Qui détient l’enregistrement, par exemple « ℗ ${Number(maxDate.slice(0, 4)) - 1} Mwezi Records ». Affichée en bas de la page de la sortie.`}>
              <input id={`${ids}-pline`} value={pLine} onChange={(e) => setPLine(e.target.value)} maxLength={STUDIO.rightsMax}
                autoComplete="off" className={cn(field, "h-12")} />
            </Field>
            {!editable && state !== "archived" ? (
              <button type="button" disabled={saving} onClick={() => void saveRightsOnly()}
                className={cn(secondaryButton, "h-11 self-start border-rvm-ink-accent text-rvm-ink-accent")}>
                Enregistrer le label et le ℗
              </button>
            ) : null}
          </fieldset>
          {editable ? (
            <button type="button" disabled={saving} onClick={() => void saveInfo()}
              className={cn(release ? secondaryButton : primaryButton, "h-12 w-full", release && "border-rvm-ink-accent text-rvm-ink-accent")}>
              {saving && !release ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
              {release ? "Enregistrer les informations" : "Créer la sortie"}
            </button>
          ) : null}
          {!release && problem ? <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p> : null}
        </section>

        {/* ── Titres, puis envoi ── */}
        {release ? (
          <div className="flex min-w-0 flex-col gap-5">
            <section aria-labelledby={`${ids}-tracks`} className={cn(card, "flex flex-col gap-3")}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={`${ids}-tracks`} className="min-w-0 flex-1 font-rvm-display text-[22px] font-black">Titres ({tracks.length} / {limit})</h2>
                {editable ? (
                  <button type="button" onClick={() => chooseFiles(null)} disabled={saving || tracks.length >= limit}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-rvm-raised px-4 text-sm font-extrabold text-rvm-text transition hover:bg-rvm-raised-hover disabled:opacity-40">
                    <Plus className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden /> Ajouter des titres
                  </button>
                ) : null}
              </div>
              <p className="text-[13px] leading-snug text-rvm-soft">MP3, M4A, WAV ou FLAC, 200 Mo au plus. Rivendy égalise le volume et prépare l’extrait de 30 s.</p>
              {sending ? (
                <p role="status" className="flex gap-2.5 rounded-2xl bg-rvm-text px-3.5 py-3 text-[13.5px] leading-snug text-white">
                  <Upload className="mt-px h-[18px] w-[18px] shrink-0 text-rvm-accent" aria-hidden />
                  Envoi en cours : gardez cet onglet ouvert et l’écran allumé jusqu’à la fin. Vous pouvez continuer à naviguer sur Rivendy.
                </p>
              ) : null}

              {tracks.length === 0 ? (
                <p className="py-3 text-[15px] text-rvm-soft">Aucun titre : ajoutez vos fichiers.</p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {tracks.map((t, i) => (
                    <TrackRow key={t.id} track={t} index={i} count={tracks.length} upload={uploads.get(t.id) ?? null} editable={editable}
                      textsEditable={state !== "archived"}
                      onMove={(d) => void move(i, d)} onEdit={() => setEditTrack(t)} onFile={() => chooseFiles(t)}
                      onRemove={() => void removeTrack(t)} />
                  ))}
                </ol>
              )}

              {editable && tracks.length < limit ? (
                <button type="button" onClick={() => chooseFiles(null)} disabled={saving}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}
                  className={cn("flex flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition @2xl:flex-row @2xl:justify-center @2xl:gap-3.5 @2xl:text-left",
                    dragOver ? "border-rvm-ink-accent bg-rvm-accent/10" : "border-rvm-line bg-rvm-ground hover:border-rvm-ink-accent/60")}>
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rvm-raised text-rvm-ink-accent"><Upload className="h-5 w-5" /></span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-extrabold">Ajouter des fichiers audio</span>
                    <span className="text-[12.5px] leading-snug text-rvm-soft">
                      <span className="@2xl:hidden">Sur iPhone, vos morceaux sont souvent dans l’app Fichiers : iCloud Drive, Téléchargements, WhatsApp.</span>
                      <span className="hidden @2xl:inline">Glissez-les ici ou cliquez pour les choisir · le titre est proposé d’après le nom du fichier.</span>
                    </span>
                  </span>
                </button>
              ) : null}
              <input ref={audioInput} type="file" accept={AUDIO_ACCEPT} className="hidden" onChange={onAudioPicked} />
            </section>

            {editable ? (
              <section aria-labelledby={`${ids}-send`} className={cn(card, "flex flex-col gap-3.5")}>
                <h2 id={`${ids}-send`} className="font-rvm-display text-[20px] font-black">Avant l’envoi</h2>
                <ul className="grid gap-2 text-sm @2xl:grid-cols-2">
                  {checklist.map((c) => (
                    <li key={c.key} className={cn("flex items-center gap-2.5", c.ok ? "text-rvm-text" : c.key === "attest" ? "text-rvm-soft" : "font-semibold text-amber-800")}>
                      {c.ok ? <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-green-700" aria-hidden />
                        : c.key === "attest" ? <Circle className="h-[18px] w-[18px] shrink-0" aria-hidden />
                        : <Clock className="h-[18px] w-[18px] shrink-0" aria-hidden />}
                      <span>{c.label}<span className="sr-only">{c.ok ? " : fait" : " : à faire"}</span></span>
                    </li>
                  ))}
                </ul>
                <label className="flex cursor-pointer items-start gap-3 border-t border-rvm-line pt-3.5">
                  <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)}
                    className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[#0B7A6E]" />
                  <span className="text-sm leading-relaxed">
                    Je détiens tous les droits sur ces titres (paroles, musique, enregistrement) et j’autorise Rivendy à les diffuser.
                  </span>
                </label>
                <button type="button" onClick={() => void submit()} disabled={saving || blocker !== null || sending}
                  className={cn(primaryButton, "h-[52px] w-full text-[15px] @2xl:w-auto @2xl:self-start @2xl:px-10")}>
                  {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null} Publier
                </button>
                {problem ? <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>
                  : blocker ? <p className="text-[13px] text-rvm-soft">{blocker}</p> : null}
                <p className="text-[12.5px] leading-snug text-rvm-muted">Votre sortie est en ligne quelques minutes après l’envoi, le temps de préparer le son (sauf nom d’un artiste protégé ou fichier tiré d’une vidéo en ligne : Rivendy la vérifie d’abord). Vous serez prévenu par une notification.</p>
              </section>
            ) : state === "pending" || state === "published" || (state === "approved" && release?.publish_when_ready) ? (
              <button type="button" onClick={() => void withdraw()} className={cn(secondaryButton, "h-12 self-start border-rvm-ink-accent text-rvm-ink-accent")}>
                {state === "published" ? "Retirer de Rivendy Musique" : release?.publish_when_ready ? "Annuler l’envoi" : "Retirer de la vérification"}
              </button>
            ) : null}
          </div>
        ) : (
          <section className={cn(card, "flex flex-col gap-2 text-[15px] leading-relaxed text-rvm-soft")}>
            <h2 className="font-rvm-display text-[20px] font-black text-rvm-text">Ensuite : vos titres</h2>
            <p>Créez la sortie avec ses informations, puis ajoutez vos fichiers audio (MP3, M4A, WAV ou FLAC, 200 Mo au plus).</p>
            <p>Un single compte 3 titres au plus, un EP 8, un album 30.</p>
          </section>
        )}
      </div>

      {editTrack ? (
        <TrackDialog track={editTrack} canEditBase={editable} ownArtistId={artist?.id ?? null} onClose={() => setEditTrack(null)}
          onSave={async (v) => { const err = await saveTrackDetails(editTrack, v); if (!err) setEditTrack(null); return err; }} />
      ) : null}
    </div>
  );
}

function Field({ id, label: text, hint, children }: { id: string; label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label}>{text}</label>
      {children}
      {hint ? <span className="text-[12.5px] text-rvm-muted">{hint}</span> : null}
    </div>
  );
}

/** Bandeau d'état, mêmes textes que l'app (notification au lieu de « dans l'app »). */
function StateBanner({ state, reason, preparing }: { state: ReleaseState; reason: string | null; preparing?: boolean | null }) {
  // Publication automatique (lot B, 2026-11-28) : son en préparation, ou validée pour sa date.
  if (preparing && (state === "pending" || state === "approved")) {
    const text = state === "pending"
      ? "Envoyée : le son est préparé automatiquement, la sortie sera en ligne dans quelques minutes. Vous serez prévenu par une notification."
      : "Validée : elle sera en ligne à la date de sortie choisie. Elle n’est plus modifiable.";
    return <p className="mt-3 max-w-3xl rounded-xl border border-green-700/35 bg-green-700/[0.08] p-3 text-sm leading-relaxed text-rvm-text">{text}</p>;
  }
  const content: Partial<Record<ReleaseState, { text: string; tone: string }>> = {
    pending: { text: "Rivendy vérifie votre sortie : elle n’est plus modifiable. Vous serez prévenu par une notification.", tone: "border-rvm-ink-accent/40 bg-rvm-ink-accent/10" },
    rejected: { text: `Refusée${reason ? ` : ${reason}` : ""}. Corrigez puis renvoyez-la.`, tone: "border-red-700/35 bg-red-700/[0.07]" },
    approved: { text: "Validée par Rivendy : la sortie sera mise en ligne prochainement. Elle n’est plus modifiable.", tone: "border-green-700/35 bg-green-700/[0.08]" },
    published: { text: "En ligne sur Rivendy Musique.", tone: "border-green-700/35 bg-green-700/[0.08]" },
    archived: { text: "Retirée : elle n’est plus écoutable.", tone: "border-rvm-line bg-rvm-raised" },
  };
  const c = content[state];
  if (!c) return null;
  return <p className={cn("mt-3 max-w-3xl rounded-xl border p-3 text-sm leading-relaxed text-rvm-text", c.tone)}>{c.text}</p>;
}

function TrackRow({ track: t, index, count, upload, editable, textsEditable, onMove, onEdit, onFile, onRemove }: {
  track: StudioTrack; index: number; count: number; upload: UploadItem | null; editable: boolean;
  /** Lot M2 : invités, paroles et crédits se modifient aussi en vérification ou en ligne. */
  textsEditable: boolean;
  onMove: (delta: -1 | 1) => void; onEdit: () => void; onFile: () => void; onRemove: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const missing = !trackHasFile(t.audio_status);
  const credits = [t.credit_authors, t.credit_composers, t.credit_producers].some((c) => (c ?? "").trim() !== "");
  const extras = [t.featuring ? `feat. ${t.featuring}` : "", t.explicit ? "Explicite" : "", t.allow_shorts === false ? "Shorts fermés" : "",
    t.lyrics?.trim() ? "Paroles" : "", credits ? "Crédits" : ""].filter(Boolean);

  let status: ReactNode;
  if (upload?.status === "uploading" || upload?.status === "queued") {
    const pct = Math.round(upload.progress * 100);
    status = (
      <span className="flex flex-col gap-1.5">
        <span className="text-[13px] text-rvm-soft">
          {upload.status === "queued" ? "En attente d’envoi…" : `Envoi en cours… ${pct} % · ${megabytesLabel(upload.file.size)}`}
        </span>
        <span role="progressbar" aria-label={`Envoi de « ${t.title} »`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
          className="block h-1.5 overflow-hidden rounded-full bg-rvm-raised">
          <span className="block h-full rounded-full bg-rvm-ink-accent transition-[width]" style={{ width: `${pct}%` }} />
        </span>
      </span>
    );
  } else if (upload?.status === "failed") {
    status = (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] font-semibold text-red-700">
        <span className="inline-flex items-center gap-1.5">
          {upload.networkCut ? <WifiOff className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />} {upload.error}
        </span>
        <button type="button" onClick={() => retryUpload(t.id)}
          className="h-9 rounded-full border border-rvm-ink-accent px-3.5 text-[13px] font-extrabold text-rvm-ink-accent hover:bg-rvm-ink-accent/10">
          Renvoyer
        </button>
      </span>
    );
  } else {
    const ok = !missing || upload?.status === "done";
    status = (
      <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold", ok ? "text-green-700" : "text-red-700")}>
        {ok ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
        {upload?.status === "done" && missing ? "Fichier reçu" : trackStatusLabel(t.audio_status)}
      </span>
    );
  }

  return (
    <li className="flex items-center gap-2 rounded-2xl border border-rvm-line bg-rvm-ground py-2.5 pl-2 pr-1.5 @2xl:pl-3">
      {editable ? (
        <span className="flex shrink-0 flex-col">
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Monter « ${t.title} »`}
            className="grid h-7 w-8 place-items-center rounded-lg text-rvm-soft hover:bg-rvm-raised disabled:opacity-25"><ChevronUp className="h-5 w-5" aria-hidden /></button>
          <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`Descendre « ${t.title} »`}
            className="grid h-7 w-8 place-items-center rounded-lg text-rvm-soft hover:bg-rvm-raised disabled:opacity-25"><ChevronDown className="h-5 w-5" aria-hidden /></button>
        </span>
      ) : null}
      <span className="w-6 shrink-0 text-center text-sm font-bold tabular-nums text-rvm-soft">{index + 1}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-[15px] font-bold">{t.title}</span>
        {extras.length ? <span className="truncate text-[12.5px] text-rvm-muted">{extras.join(" · ")}</span> : null}
        {status}
      </span>
      {editable ? (
        <span className="relative shrink-0">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={`Actions pour « ${t.title} »`}
            className="grid h-11 w-11 place-items-center rounded-full text-rvm-soft hover:bg-rvm-raised"><MoreVertical className="h-5 w-5" aria-hidden /></button>
          {menu ? (
            <>
              <button type="button" aria-label="Fermer le menu" tabIndex={-1} onClick={() => setMenu(false)} className="fixed inset-0 z-40 cursor-default" />
              <span role="menu" className="absolute right-0 top-full z-50 mt-1 flex w-56 flex-col rounded-2xl border border-rvm-line bg-rvm-surface p-1.5 shadow-xl">
                <MenuItem onClick={() => { setMenu(false); onEdit(); }}>Modifier</MenuItem>
                <MenuItem onClick={() => { setMenu(false); onFile(); }}>{missing ? "Envoyer le fichier" : "Remplacer le fichier"}</MenuItem>
                <MenuItem danger onClick={() => { setMenu(false); onRemove(); }}>Retirer</MenuItem>
              </span>
            </>
          ) : null}
        </span>
      ) : textsEditable ? (
        <button type="button" onClick={onEdit} aria-label={`Invités, paroles et crédits de « ${t.title} »`} title="Invités, paroles et crédits"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-rvm-ink-accent hover:bg-rvm-raised">
          <PenLine className="h-5 w-5" aria-hidden />
        </button>
      ) : null}
    </li>
  );
}

function MenuItem({ onClick, danger = false, children }: { onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" role="menuitem" onClick={onClick}
      className={cn("flex h-11 items-center rounded-xl px-3 text-left text-sm font-semibold hover:bg-rvm-raised", danger ? "text-red-700" : "text-rvm-text")}>
      {children}
    </button>
  );
}

type TrackValues = {
  title: string; explicit: boolean; allowShorts: boolean; guests: StudioGuest[];
  lyrics: string; authors: string; composers: string; producers: string;
};

/**
 * Audit 23, lot M2 (« Studio 1 », 2026-12-12) : la fenêtre d'un titre en
 * quatre rubriques — titre, invités, paroles, crédits — et un seul
 * « Enregistrer ». Hors brouillon, le titre se lit ; invités, paroles et
 * crédits se modifient. Miroir de l'app (musique_track_sheet.dart).
 */
function TrackDialog({ track, canEditBase, ownArtistId, onClose, onSave }: {
  track: StudioTrack; canEditBase: boolean; ownArtistId: string | null; onClose: () => void;
  /** Rend le message d'erreur, ou null si c'est enregistré. */
  onSave: (v: TrackValues) => Promise<string | null>;
}) {
  const ids = useId();
  const [title, setTitle] = useState(track.title);
  const [explicit, setExplicit] = useState(track.explicit);
  const [shorts, setShorts] = useState(track.allow_shorts !== false);
  const [guests, setGuests] = useState<StudioGuest[]>(() => initialGuests(track));
  const [lyrics, setLyrics] = useState(track.lyrics ?? "");
  const [authors, setAuthors] = useState(track.credit_authors ?? "");
  const [composers, setComposers] = useState(track.credit_composers ?? "");
  const [producers, setProducers] = useState(track.credit_producers ?? "");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bad = canEditBase && (title.trim().length < 1 || title.trim().length > STUDIO.titleMax);
  const section = "text-[12px] font-extrabold uppercase tracking-[0.1em] text-rvm-soft";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (bad) return;
    const problemText = guestsProblem(guests);
    if (problemText) {
      setError(problemText);
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onSave({ title, explicit, allowShorts: shorts, guests, lyrics, authors, composers, producers });
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <DialogShell onClose={onClose} labelledBy={`${ids}-t`} layerClassName="z-[75]"
      panelClassName="rvm-scope flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl border border-rvm-line bg-rvm-surface text-rvm-text shadow-2xl sm:rounded-3xl">
      <form onSubmit={(e) => void submit(e)} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 px-5 pb-2 pt-5">
          <h2 id={`${ids}-t`} className="min-w-0 flex-1 font-rvm-display text-[22px] font-black">Modifier le titre</h2>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-rvm-soft hover:bg-rvm-raised">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pb-5">
          <p className={section}>Titre</p>
          {canEditBase ? (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${ids}-title`} className={label}>Titre</label>
                <input id={`${ids}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={STUDIO.titleMax} className={cn(field, "h-12")} />
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="flex-1 text-[15px] font-semibold">Contenu explicite</span>
                <input type="checkbox" role="switch" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} className="h-6 w-6 accent-[#0B7A6E]" />
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="flex flex-1 flex-col">
                  <span className="text-[15px] font-semibold">Ouvert aux Shorts</span>
                  <span className="text-[12.5px] text-rvm-muted">Les créateurs peuvent l’utiliser comme son.</span>
                </span>
                <input type="checkbox" role="switch" checked={shorts} onChange={(e) => setShorts(e.target.checked)} className="h-6 w-6 accent-[#0B7A6E]" />
              </label>
            </>
          ) : (
            <div>
              <p className="text-[15px] font-bold">{track.title}</p>
              <p className="text-[12.5px] text-rvm-muted">Le titre, le contenu explicite et les Shorts se changent tant que la sortie est un brouillon.</p>
            </div>
          )}

          <p className={cn(section, "mt-2")}>Invités</p>
          <div className="flex flex-wrap items-center gap-2">
            {guests.map((g, i) => (
              <span key={`${g.artist_id ?? g.name}-${i}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rvm-raised pl-3 pr-1 text-sm font-semibold">
                {g.artist_id ? <UserRound className="h-4 w-4 text-rvm-ink-accent" aria-hidden /> : null}
                {g.name}{g.status === "pending" ? <span className="font-normal text-rvm-soft"> · en attente</span> : null}
                <button type="button" onClick={() => setGuests(guests.filter((_, j) => j !== i))} aria-label={`Retirer ${g.name}`}
                  className="grid h-7 w-7 place-items-center rounded-full text-rvm-soft hover:bg-rvm-text/10"><X className="h-4 w-4" aria-hidden /></button>
              </span>
            ))}
            <button type="button" onClick={() => setPicking((v) => !v)} disabled={!picking && guests.length >= STUDIO.guestsMax} aria-expanded={picking}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rvm-line px-3.5 text-sm font-semibold hover:border-rvm-ink-accent disabled:opacity-40">
              <UserPlus className="h-4 w-4 text-rvm-ink-accent" aria-hidden /> Ajouter un invité
            </button>
          </div>
          {picking ? <GuestPicker guests={guests} ownArtistId={ownArtistId} onChange={setGuests} onDone={() => setPicking(false)} /> : null}

          <p className={cn(section, "mt-2")}>Paroles</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-lyrics`} className="sr-only">Paroles (facultatif)</label>
            <textarea id={`${ids}-lyrics`} value={lyrics} onChange={(e) => setLyrics(e.target.value)} maxLength={STUDIO.lyricsMax} rows={8}
              placeholder="Un vers par ligne, une ligne vide entre deux couplets." className={cn(field, "min-h-[160px] resize-y py-3 leading-relaxed")} />
            <span className="flex justify-between gap-3 text-[12.5px] text-rvm-muted">
              <span>Affichées telles quelles dans le lecteur. L’équipe Rivendy peut les corriger.</span>
              <span className="shrink-0 tabular-nums">{lyrics.length} / {STUDIO.lyricsMax.toLocaleString("fr-FR")}</span>
            </span>
          </div>

          <p className={cn(section, "mt-2")}>Crédits</p>
          {([["authors", "Auteur(s) des paroles", authors, setAuthors], ["composers", "Compositeur(s)", composers, setComposers],
            ["producers", "Producteur(s)", producers, setProducers]] as const).map(([key, text, value, set]) => (
            <div key={key} className="flex flex-col gap-1.5">
              <label htmlFor={`${ids}-${key}`} className={label}>{text}</label>
              <input id={`${ids}-${key}`} value={value} onChange={(e) => set(e.target.value)} maxLength={STUDIO.creditMax} className={cn(field, "h-12")} />
            </div>
          ))}
          {error ? <p role="alert" className="text-sm font-semibold text-red-700">{error}</p> : null}
        </div>
        <div className="flex justify-end gap-2 border-t border-rvm-line px-5 py-3">
          <button type="button" onClick={onClose} className="h-11 rounded-full px-4 text-sm font-bold text-rvm-text hover:bg-rvm-raised">Annuler</button>
          <button type="submit" disabled={busy || bad} className={primaryButton}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Enregistrer
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

/**
 * « Ajouter un invité » (lot M2) : un artiste de Rivendy (il reçoit une
 * demande) ou un nom libre (du texte, sans lien).
 */
function GuestPicker({ guests, ownArtistId, onChange, onDone }: {
  guests: StudioGuest[]; ownArtistId: string | null; onChange: (g: StudioGuest[]) => void; onDone: () => void;
}) {
  const ids = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Array<{ id: string; name: string; subtitle: string; avatarUrl: string | null }>>([]);
  const [phase, setPhase] = useState<"idle" | "loading" | "failed">("idle");
  const [free, setFree] = useState("");
  const full = guests.length >= STUDIO.guestsMax;
  const small = "text-[12px] font-extrabold uppercase tracking-[0.1em] text-rvm-soft";

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setPhase("idle");
      return;
    }
    let alive = true;
    setPhase("loading");
    const timer = window.setTimeout(() => {
      searchArtists(q, ownArtistId).then(
        (h) => { if (alive) { setHits(h); setPhase("idle"); } },
        () => { if (alive) setPhase("failed"); },
      );
    }, 300);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [query, ownArtistId]);

  const chosen = (id: string) => guests.some((g) => g.artist_id === id);
  const toggle = (h: { id: string; name: string }) => {
    if (chosen(h.id)) onChange(guests.filter((g) => g.artist_id !== h.id));
    else if (!full) onChange([...guests, { artist_id: h.id, name: h.name, status: "pending" }]);
  };
  const addFree = () => {
    const name = free.trim().slice(0, STUDIO.guestNameMax);
    if (!name || full) return;
    onChange([...guests, { artist_id: null, name, status: "free" }]);
    setFree("");
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-rvm-line bg-rvm-ground p-3.5">
      <label htmlFor={`${ids}-q`} className="sr-only">Rechercher un artiste Rivendy</label>
      <span className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-rvm-soft" aria-hidden />
        <input id={`${ids}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          placeholder="Rechercher un artiste Rivendy" className={cn(field, "h-12 pl-10")} />
      </span>
      <p className={small}>Artistes sur Rivendy</p>
      {phase === "loading" ? <p className="text-sm text-rvm-soft">Recherche…</p>
        : phase === "failed" ? <p className="text-sm text-rvm-soft">Recherche impossible. Vérifiez votre connexion.</p>
        : query.trim().length >= 2 && hits.length === 0 ? <p className="text-sm text-rvm-soft">Aucun artiste trouvé : ajoutez son nom plus bas.</p>
        : hits.length === 0 ? <p className="text-[13px] text-rvm-muted">Tapez au moins 2 lettres de son nom.</p> : null}
      {hits.length ? (
        <ul className="flex flex-col gap-1">
          {hits.map((h) => (
            <li key={h.id} className="flex items-center gap-3">
              <Cover url={h.avatarUrl} size={160} alt="" className="h-10 w-10 shrink-0" rounded="rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{h.name}</span>
                <span className="block truncate text-[12.5px] text-rvm-muted">{h.subtitle}</span>
              </span>
              <button type="button" onClick={() => toggle(h)} disabled={!chosen(h.id) && full} aria-pressed={chosen(h.id)}
                className={cn("h-9 shrink-0 rounded-full px-3.5 text-sm font-bold transition disabled:opacity-40",
                  chosen(h.id) ? "bg-rvm-text text-white" : "border border-rvm-line text-rvm-text hover:border-rvm-ink-accent")}>
                {chosen(h.id) ? "Dans le titre" : "Inviter"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {guests.some((g) => g.artist_id && g.status === "pending") ? (
        <p className="rounded-xl bg-rvm-raised px-3 py-2.5 text-[13px] leading-snug">
          Un artiste invité reçoit une demande. Le titre s’ajoute à sa page après son accord ; d’ici là, son nom s’affiche sans lien.
        </p>
      ) : null}
      <p className={cn(small, "mt-1 border-t border-rvm-line pt-3")}>Pas sur Rivendy ?</p>
      <p className="text-[13px] text-rvm-soft">Écrivez son nom : il s’affiche sur le titre, sans lien.</p>
      <div className="flex gap-2">
        <label htmlFor={`${ids}-free`} className="sr-only">Nom de l’invité</label>
        <input id={`${ids}-free`} value={free} onChange={(e) => setFree(e.target.value)} maxLength={STUDIO.guestNameMax} autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFree(); } }}
          placeholder="Nom de l’invité" className={cn(field, "h-11 min-w-0 flex-1")} />
        <button type="button" onClick={addFree} disabled={full || !free.trim()}
          className="h-11 shrink-0 rounded-full border border-rvm-line px-4 text-sm font-bold hover:border-rvm-ink-accent disabled:opacity-40">
          Ajouter
        </button>
      </div>
      {full ? <p className="text-[12.5px] text-rvm-muted">{STUDIO.guestsMax} invités au plus par titre.</p> : null}
      <button type="button" onClick={onDone} className={cn(primaryButton, "self-end")}>Terminé</button>
    </div>
  );
}
