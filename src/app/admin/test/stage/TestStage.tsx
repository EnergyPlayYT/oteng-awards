"use client";
import { Stage } from "@/app/reveal/RevealStage";
import { testState } from "@/lib/testrun";
import { useTestRun } from "../useTestRun";

/** Bühne des Testlaufs. Folgt der Steuerung im Testbereich desselben Browsers. */
export default function TestStage() {
  const { run } = useTestRun();
  return <Stage state={run && testState(run, "stage")} test />;
}
