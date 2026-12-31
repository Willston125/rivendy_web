import type { Metadata } from "next";
import { JeuxHome } from "@/features/jeux/jeux-home";

const title = "Rivendy Jeux — Jouez tout de suite, sans rien installer";
const description = "Les jeux de Rivendy, nés aux Comores : choisissez, jouez tout de suite, seul ou à deux. Sans publicité, sans rien installer.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/jeux" },
  openGraph: { title, description, url: "/jeux", images: [{ url: "/jeux/og-jeux.jpg", width: 1200, height: 630 }] },
};

export default function JeuxPage() {
  return <JeuxHome />;
}
