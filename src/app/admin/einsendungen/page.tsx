import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import SubmissionsAdmin from "./SubmissionsAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Einsendungen · OTENG AWARD'S", robots: { index: false } };

export default async function SubmissionsPage() {
  if (!(await getAdmin())) redirect("/admin/login");
  return <SubmissionsAdmin />;
}
