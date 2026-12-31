import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JEUX_CATALOG } from "@/features/jeux/jeux-catalog";
import { publicGames } from "@/features/jeux/jeux-logic";
import { GamePage } from "@/features/jeux/jeux-page";

type Props = { params: Promise<{ id: string }> };
const games = publicGames(JEUX_CATALOG);

export const dynamicParams = false;
export const generateStaticParams = () => games.map((e) => ({ id: e.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const game = games.find((e) => e.id === id);
  if (!game) return {};
  const title = `${game.title} — Rivendy Jeux`;
  return {
    title,
    description: game.description,
    alternates: { canonical: `/jeux/fiche/${game.id}` },
    openGraph: { title, description: game.description, url: `/jeux/fiche/${game.id}`, images: [{ url: "/jeux/og-jeux.jpg", width: 1200, height: 630 }] },
  };
}

export default async function JeuFichePage({ params }: Props) {
  const { id } = await params;
  const game = games.find((e) => e.id === id);
  if (!game) notFound();
  return <GamePage game={game} />;
}
