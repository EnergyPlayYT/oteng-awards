import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import RevealControl from "./RevealControl";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reveal-Steuerung · OTENG AWARD'S", robots: { index: false } };

export default async function AdminRevealPage() {
  if (!(await getAdmin())) redirect("/admin/login");
  return <RevealControl />;
}
