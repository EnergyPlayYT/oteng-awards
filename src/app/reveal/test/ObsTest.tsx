"use client";
import { useEffect, useState } from "react";
import { autopilotStep, createAutopilotRun, testState, type TestRun } from "@/lib/testrun";
import { Stage } from "../RevealStage";

export default function ObsTest() {
  const [run, setRun] = useState<TestRun | null>(null);
  useEffect(() => {
    let current = createAutopilotRun();
    let timer: ReturnType<typeof setTimeout>;
    setRun(current);
    const tick = () => {
      const step = autopilotStep(current);
      current = { ...step.run, version: current.version + 1 };
      setRun(current);
      timer = setTimeout(tick, step.wait);
    };
    timer = setTimeout(tick, 5000);
    return () => clearTimeout(timer);
  }, []);
  return <Stage state={run && testState(run, "stage")} test />;
}
