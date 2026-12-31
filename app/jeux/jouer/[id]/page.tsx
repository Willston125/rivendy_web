import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JEUX_CATALOG } from "@/features/jeux/jeux-catalog";
import { isPlayable, publicGames } from "@/features/jeux/jeux-logic";
import { GamePlayer } from "@/features/jeux/jeux-player";

type Props = { params: Promise<{ id: string }> };
const games = publicGames(JEUX_CATALOG).filter(isPlayable);

export const dynamicParams = false;
export const generateStaticParams = () => games.map((e) => ({ id: e.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const game = games.find((e) => e.id === id);
  return game ? { title: `${game.title} — Rivendy Jeux`, alternates: { canonical: `/jeux/fiche/${game.id}` }, robots: { index: false } } : {};
}

export default async function JouerPage({ params }: Props) {
  const { id } = await params;
  const game = games.find((e) => e.id === id);
  if (!game) notFound();
  return <GamePlayer game={game} />;
}
