import { describe, expect, it } from "vitest";
import { formatDuration, parseClipUrl } from "@/lib/clip-url";
import { computeResults, entryCount, groupSize, rankClips } from "@/lib/results";
import { findRevealedClip, publicReveal } from "@/lib/reveal";
import type { ClipInfo, ConfigCategory, EventResults } from "@/lib/types";

const clip = (id: string): ClipInfo => ({
  id,
  twitchClipId: `T${id}`,
  url: `https://clips.twitch.tv/T${id}`,
  title: `Titel ${id}`,
  creatorName: `Ersteller ${id}`,
  broadcasterName: "Oteng77",
  thumbnailUrl: "",
  duration: 30,
});
const person = { id: "p", twitchId: "p", login: "p", displayName: "P", avatarUrl: "" };

describe("parseClipUrl", () => {
  it.each([
    ["https://clips.twitch.tv/AwkwardHelplessSalamanderSwiftRage", "AwkwardHelplessSalamanderSwiftRage"],
    ["https://www.twitch.tv/oteng77/clip/FunnyClip-abc_123?filter=clips&range=7d", "FunnyClip-abc_123"],
    ["https://m.twitch.tv/oteng77/clip/FunnyClip-abc_123", "FunnyClip-abc_123"],
    ["https://twitch.tv/clip/FunnyClip", "FunnyClip"],
    ["https://clips.twitch.tv/embed?clip=FunnyClip&parent=x.de", "FunnyClip"],
    ["  clips.twitch.tv/FunnyClip  ", "FunnyClip"],
  ])("akzeptiert %s", (url, id) => expect(parseClipUrl(url)).toBe(id));

  it.each([
    "",
    "kein link",
    "https://www.youtube.com/watch?v=abc",
    "https://www.twitch.tv/videos/123456",
    "https://www.twitch.tv/oteng77",
    "https://clips.twitch.tv/",
    "https://clips.twitch.tv.evil.com/FunnyClip",
    "https://evil.com/clips.twitch.tv/FunnyClip",
    "https://clips.twitch.tv@evil.com/FunnyClip",
    "https://user:pw@clips.twitch.tv/FunnyClip",
    "https://clips.twitch.tv:8443/FunnyClip",
    "javascript:alert(1)//clips.twitch.tv/FunnyClip",
    "https://clips.twitch.tv/Funny%22Clip",
    "https://clips.twitch.tv/a/b",
  ])("lehnt ab: %s", (url) => expect(parseClipUrl(url)).toBeNull());

  it("formatiert die Dauer", () => {
    expect(formatDuration(73.4)).toBe("1:13");
    expect(formatDuration(9)).toBe("0:09");
    expect(formatDuration(null)).toBeNull();
  });
});

const categories: ConfigCategory[] = [
  { id: "moty", name: "Mod", abbreviation: null, description: null, priority: 1, nominees: [person] }, // Altdaten ohne Typ
  { id: "clips", type: "CLIP", name: "Clip of the Year", abbreviation: null, description: null, priority: 2, nominees: [], clips: [clip("a"), clip("b"), clip("c")] },
];
const results = computeResults(categories, new Map([["moty:p", 5], ["clips:a", 4], ["clips:b", 1], ["clips:p", 99]]), 5);

describe("Clip-Kategorien", () => {
  it("bildet Plätze aus Clips und ignoriert fremde IDs", () => {
    const c = results.categories[0];
    expect(c.type).toBe("CLIP");
    expect(c.totalVotes).toBe(5);
    expect(c.groups.map((g) => [g.place, g.votes, g.clips?.map((x) => x.id), g.nominees.length])).toEqual([
      [3, 0, ["c"], 0],
      [2, 1, ["b"], 0],
      [1, 4, ["a"], 0],
    ]);
  });
  it("behandelt Kategorien ohne Typ als Kandidaten-Kategorie", () => {
    expect(results.categories[1].type).toBe("CANDIDATE");
    expect(results.categories[1].groups[0].nominees[0].id).toBe("p");
    expect(categories.map(entryCount)).toEqual([1, 3]);
  });
  it("Gleichstand ergibt einen geteilten Platz", () => {
    const [g] = rankClips([clip("a"), clip("b")], new Map([["a", 2], ["b", 2]]));
    expect([g.place, groupSize(g)]).toEqual([1, 2]);
  });
  it("gibt nicht enthüllte Clips nie öffentlich heraus", () => {
    const pos = { categoryIndex: 0, revealedCount: 1, finale: false, paused: false };
    const json = JSON.stringify(publicReveal({ ...pos, playingClipId: "a" }, results));
    expect(json).toContain("Titel c");
    expect(json).not.toContain("Titel a");
    expect(json).not.toContain("Titel b");
    expect(publicReveal({ ...pos, playingClipId: "c" }, results).playingClip?.id).toBe("c");
    expect(findRevealedClip(pos, results, "a")).toBeNull();
  });
  it("verarbeitet gespeicherte Ergebnisse aus der Zeit vor dem Update", () => {
    const old = JSON.parse(
      JSON.stringify({ totalBallots: 1, computedAt: "", categories: [{ id: "x", name: "X", abbreviation: null, description: null, priority: 1, totalVotes: 1, groups: [{ place: 1, votes: 1, nominees: [person] }] }] }),
    ) as EventResults;
    const r = publicReveal({ categoryIndex: 0, revealedCount: 1, finale: false, paused: false }, old);
    expect(r.category?.type).toBe("CANDIDATE");
    expect(r.playingClip).toBeNull();
  });
});
