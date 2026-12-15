// Gemeinsame Typen für Server und Client (keine Server-Abhängigkeiten).

export type EventStatus = "SETUP" | "VOTING" | "CLOSED" | "REVEAL";

export type NomineeInfo = {
  id: string;
  twitchId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
};

export type CategoryType = "CANDIDATE" | "CLIP";

export type ClipInfo = {
  id: string;
  twitchClipId: string;
  url: string;
  title: string;
  creatorName: string;
  broadcasterName: string;
  thumbnailUrl: string;
  duration: number | null;
};

export type ConfigCategory = {
  id: string;
  /** Fehlt nur in Daten aus der Zeit vor den Clip-Kategorien → Kandidaten-Kategorie. */
  type?: CategoryType;
  name: string;
  abbreviation: string | null;
  description: string | null;
  priority: number;
  nominees: NomineeInfo[];
  /** Nur bei Clip-Kategorien befüllt. */
  clips?: ClipInfo[];
};

/** Beim Votingstart eingefrorene Konfiguration (sortiert nach Priorität, 1 = wichtigste). */
export type FrozenConfig = { categories: ConfigCategory[]; frozenAt: string };

/** Eine Platzierung. Bei Gleichstand enthält sie mehrere Kandidaten (geteilter Platz). */
export type PlacementGroup = {
  place: number;
  votes: number;
  nominees: NomineeInfo[];
  /** Gesetzt bei Clip-Kategorien; nominees ist dann leer. */
  clips?: ClipInfo[];
};

export type CategoryResult = {
  id: string;
  type?: CategoryType;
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
    type: CategoryType;
    name: string;
    abbreviation: string | null;
    description: string | null;
    totalGroups: number;
    revealedCount: number;
    complete: boolean;
    /** Nur bereits enthüllte Platzierungen, in Enthüllungsreihenfolge. */
    revealed: PlacementGroup[];
  };
  /** Clip, der gerade auf der Bühne läuft (vom Admin gestartet). */
  playingClip: ClipInfo | null;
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
