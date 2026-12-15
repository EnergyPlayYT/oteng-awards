import type { ConfigCategory, EventResults, EventStatus } from "@/lib/types";

/** JSON-Form der Admin-Übersicht (siehe getAdminOverview). */
export type AdminOverviewDTO = {
  event: { id: string; name: string; status: EventStatus; startedAt: string | null; endedAt: string | null; version: number };
  stats: { categories: number; nominees: number; nominations: number; clips: number; openSubmissions: number; ballots: number; users: number };
  categories: ConfigCategory[];
  liveCounts: Record<string, number> | null;
  results: EventResults | null;
  reveal: { categoryIndex: number; revealedCount: number; finale: boolean; paused: boolean; playingClipId: string | null } | null;
};
