import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/session";
import AdminDashboard from "./AdminDashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin Panel · OTENG AWARD'S", robots: { index: false } };

export default async function AdminPage() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return <AdminDashboard adminName={admin.username} />;
}
