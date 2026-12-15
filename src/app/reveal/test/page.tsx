import ObsTest from "./ObsTest";

export const metadata = { title: "OTENG AWARD'S – Testbühne", robots: { index: false } };

/** OBS-Testbühne: läuft mit erfundenen Daten von selbst, weil OBS nicht als Admin angemeldet ist. */
export default function ObsTestPage() {
  return <ObsTest />;
}
