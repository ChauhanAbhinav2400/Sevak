import { notFound } from "next/navigation";
import { Application } from "../../components/app";
const routes = [
  "home",
  "bazaar",
  "shop",
  "register-shop",
  "rides",
  "publish",
  "vehicle",
  "delivery",
  "activity",
  "profile",
  "inbox",
  "admin",
  "market",
  "report",
];
export default async function Page({
  params,
}: {
  params: Promise<{ screen?: string[] }>;
}) {
  const { screen = [] } = await params;
  const route = screen[0] || "home";
  if (!routes.includes(route) || screen.length > 2) notFound();
  return <Application route={route} id={screen[1]} />;
}
