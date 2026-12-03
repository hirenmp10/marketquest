import Game from "@/components/Game";
import { views, type View } from "@/components/navigation";
import { notFound } from "next/navigation";
import { mode } from "@/lib/db";
export default async function Page({
  params,
}: {
  params: Promise<{ screen?: string[] }>;
}) {
  const { screen } = await params;
  const view = screen?.[0] || "home";
  if ((screen && screen.length > 1) || !views.includes(view as View))
    notFound();
  return <Game initial={view as View} hosted={mode() === "hosted"} />;
}
