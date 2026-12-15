import SubmitClient from "./SubmitClient";
import { LegalFooter } from "@/components/LegalFooter";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nominierungen & Clips einreichen · OTENG AWARD'S" };

export default function SubmitPage() {
  return (
    <>
      <SubmitClient />
      <LegalFooter />
    </>
  );
}
