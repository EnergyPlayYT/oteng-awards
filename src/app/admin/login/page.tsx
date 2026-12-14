import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · OTENG AWARD'S", robots: { index: false } };

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect("/admin");
  return <LoginForm />;
}
