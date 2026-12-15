import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import TestLab from "./TestLab";

export const dynamic = "force-dynamic";
export const metadata = { title: "Testbereich · OTENG AWARD'S", robots: { index: false } };

export default async function TestPage() {
  if (!(await getAdmin())) redirect("/admin/login");
  return <TestLab />;
}
