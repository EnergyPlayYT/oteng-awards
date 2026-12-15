import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import TestStage from "./TestStage";

export const dynamic = "force-dynamic";
export const metadata = { title: "Testbühne · OTENG AWARD'S", robots: { index: false } };

export default async function TestStagePage() {
  if (!(await getAdmin())) redirect("/admin/login");
  return <TestStage />;
}
