-- 24-Stunden-Cooldown: mehrere Abstimmungen pro Twitch-Account und Event,
-- höchstens eine pro 24 Stunden (geprüft über "VoteCooldown").

-- DropIndex
DROP INDEX "Ballot_eventId_voterTwitchId_key";
DROP INDEX "Vote_eventId_voterTwitchId_categoryId_key";
DROP INDEX "ClipVote_eventId_voterTwitchId_categoryId_key";

-- CreateTable
CREATE TABLE "VoteCooldown" (
    "eventId" TEXT NOT NULL,
    "voterTwitchId" TEXT NOT NULL,
    "lastVoteAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoteCooldown_pkey" PRIMARY KEY ("eventId","voterTwitchId")
);

-- CreateIndex
CREATE INDEX "Ballot_eventId_voterTwitchId_idx" ON "Ballot"("eventId", "voterTwitchId");

-- AddForeignKey
ALTER TABLE "VoteCooldown" ADD CONSTRAINT "VoteCooldown_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "VotingEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bisherige Abstimmungen übernehmen, damit niemand sofort erneut abstimmen kann
INSERT INTO "VoteCooldown" ("eventId", "voterTwitchId", "lastVoteAt")
SELECT "eventId", "voterTwitchId", MAX("createdAt") FROM "Ballot" GROUP BY "eventId", "voterTwitchId";
