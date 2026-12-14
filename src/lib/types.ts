// Gemeinsame Typen für Server und Client (keine Server-Abhängigkeiten).

export type EventStatus = "SETUP" | "VOTING" | "CLOSED" | "REVEAL";

export type NomineeInfo = {
  id: string;
  twitchId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
};

export type ConfigCategory = {
  id: string;
  name: string;
  abbreviation: string | null;
  description: string | null;
  priority: number;
  nominees: NomineeInfo[];
};

/** Beim Votingstart eingefrorene Konfiguration (sortiert nach Priorität, 1 = wichtigste). */
export type FrozenConfig = { categories: ConfigCategory[]; frozenAt: string };

/** Eine Platzierung. Bei Gleichstand enthält sie mehrere Kandidaten (geteilter Platz). */
export type PlacementGroup = {
  place: number;
  votes: number;
  nominees: NomineeInfo[];
};

export type CategoryResult = {
  id: string;
  name: string;
  abbreviation: string | null;
  description: string | null;
  priority: number;
  totalVotes: number;
  /** In Enthüllungsreihenfolge: letzter Platz zuerst, Gewinner zuletzt. */
  groups: PlacementGroup[];
};

/** Kategorien in Enthüllungsreihenfolge: unwichtigste zuerst, wichtigste zuletzt. */
export type EventResults = { categories: CategoryResult[]; totalBallots: number; computedAt: string };

export type RevealPosition = {
  categoryIndex: number; // -1 = Eröffnung
  revealedCount: number;
  finale: boolean;
  paused: boolean;
};

// ---------- Öffentlicher Zustand (geht an jeden Besucher / OBS) ----------

export type PublicVotingCategory = Omit<ConfigCategory, "priority">;

export type PublicReveal = {
  paused: boolean;
  finale: boolean;
  categoryIndex: number;
  categoryCount: number;
  category: null | {
    id: string;
    name: string;
    abbreviation: string | null;
    description: string | null;
    totalGroups: number;
    revealedCount: number;
    complete: boolean;
    /** Nur bereits enthüllte Platzierungen, in Enthüllungsreihenfolge. */
    revealed: PlacementGroup[];
  };
  /** Gewinner aller vollständig enthüllten Kategorien. */
  winners: { categoryId: string; categoryName: string; abbreviation: string | null; group: PlacementGroup }[];
};

export type PublicState = {
  eventId: string;
  eventName: string;
  status: EventStatus;
  version: number;
  voting: PublicVotingCategory[] | null;
  reveal: PublicReveal | null;
};
