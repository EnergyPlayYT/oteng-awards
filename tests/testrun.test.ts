import { describe, expect, it } from "vitest";
import {
  acceptTestSubmission,
  applyTestReveal,
  autopilotStep,
  createAutopilotRun,
  createTestRun,
  sampleClips,
  simulateVotes,
  testState,
  type TestSubmission,
} from "@/lib/testrun";
import type { ConfigCategory } from "@/lib/types";

const empty: ConfigCategory = { id: "moty", type: "CANDIDATE", name: "Mod of the Year", abbreviation: "MOTY", description: null, priority: 1, nominees: [] };
const clipSub = (clip = sampleClips()[0]): TestSubmission => ({ id: "s1", status: "NEW", title: "", detail: "", entry: { type: "CLIP", clip } });

describe("Testlauf", () => {
  it("füllt leere Kategorien, ergänzt eine Clip-Kategorie und lässt das Original unberührt", () => {
    const run = createTestRun([empty]);
    expect(empty.nominees).toHaveLength(0);
    expect(run.categories.map((c) => c.type)).toEqual(["CANDIDATE", "CLIP"]);
    expect(run.categories.every((c) => (c.clips ?? c.nominees).length >= 2)).toBe(true);
  });

  it("übernimmt neue Clips genau einmal und lehnt doppelte ab", () => {
    const base = createTestRun([empty]);
    const fresh = { ...sampleClips()[0], id: "neu", twitchClipId: "neu" };
    const ok = acceptTestSubmission({ ...base, inbox: [clipSub(fresh)] }, "s1");
    expect(ok.categories[1].clips).toHaveLength(5);
    expect(acceptTestSubmission(ok, "s1")).toBe(ok);
    expect(() => acceptTestSubmission({ ...base, inbox: [clipSub()] }, "s1")).toThrow(/bereits/);
  });

  it("erzeugt auf Wunsch einen Gleichstand auf Platz 1", () => {
    for (const c of simulateVotes(createTestRun([empty]), true).results!.categories) {
      const top = c.groups.at(-1)!;
      expect(top.place).toBe(1);
      expect((top.clips ?? top.nominees).length).toBeGreaterThan(1);
    }
  });

  it("zeigt auf der Testbühne nur Enthülltes und spielt nur enthüllte Clips", () => {
    const run = applyTestReveal(simulateVotes(createTestRun([empty]), false), { action: "start" });
    expect(testState(run, "stage").reveal!.category!.revealed).toHaveLength(0);
    const winner = run.results!.categories[0].groups.at(-1)!.clips![0].id;
    expect(() => applyTestReveal(run, { action: "playClip", clipId: winner })).toThrow(/nicht enthüllt/);
  });

  it("OBS-Testshow spielt den Clip, erreicht das Finale und beginnt von vorn", () => {
    let run = createAutopilotRun();
    let played = false;
    let finale = false;
    for (let i = 0; i < 40 && !(finale && !run.reveal!.finale); i++) {
      run = autopilotStep(run).run;
      played ||= Boolean(run.reveal!.playingClipId);
      finale ||= run.reveal!.finale;
    }
    expect([played, finale, run.reveal!.categoryIndex]).toEqual([true, true, -1]);
  });
});
