-- CreateEnum
CREATE TYPE "CategoryType" AS ENUM ('CANDIDATE', 'CLIP');

-- CreateEnum
CREATE TYPE "SubmissionType" AS ENUM ('CATEGORY', 'CANDIDATE', 'CLIP');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('NEW', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "type" "CategoryType" NOT NULL DEFAULT 'CANDIDATE';

-- AlterTable
ALTER TABLE "RevealState" ADD COLUMN     "playingClipId" TEXT;

-- CreateTable
CREATE TABLE "Clip" (
    "id" TEXT NOT NULL,
    "twitchClipId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "creatorName" TEXT NOT NULL,
    "broadcasterName" TEXT NOT NULL,
    "thumbnailUrl" TEXT NOT NULL,
    "duration" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Clip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategoryClip" (
    "categoryId" TEXT NOT NULL,
    "clipId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoryClip_pkey" PRIMARY KEY ("categoryId","clipId")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "SubmissionType" NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'NEW',
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "title" TEXT NOT NULL,
    "abbreviation" TEXT,
    "description" TEXT,
    "reason" TEXT,
    "categoryId" TEXT,
    "categoryName" TEXT,
    "candidateTwitchId" TEXT,
    "candidateLogin" TEXT,
    "candidateDisplayName" TEXT,
    "candidateAvatarUrl" TEXT,
    "clipId" TEXT,
    "clipUrl" TEXT,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClipVote" (
    "id" TEXT NOT NULL,
    "ballotId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "voterTwitchId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "clipId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClipVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Clip_twitchClipId_key" ON "Clip"("twitchClipId");

-- CreateIndex
CREATE INDEX "Submission_eventId_status_type_idx" ON "Submission"("eventId", "status", "type");

-- CreateIndex
CREATE INDEX "Submission_userId_idx" ON "Submission"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_eventId_dedupeKey_key" ON "Submission"("eventId", "dedupeKey");

-- CreateIndex
CREATE INDEX "ClipVote_categoryId_clipId_idx" ON "ClipVote"("categoryId", "clipId");

-- CreateIndex
CREATE UNIQUE INDEX "ClipVote_eventId_voterTwitchId_categoryId_key" ON "ClipVote"("eventId", "voterTwitchId", "categoryId");

-- AddForeignKey
ALTER TABLE "CategoryClip" ADD CONSTRAINT "CategoryClip_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryClip" ADD CONSTRAINT "CategoryClip_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "Clip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "VotingEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "Clip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClipVote" ADD CONSTRAINT "ClipVote_ballotId_fkey" FOREIGN KEY ("ballotId") REFERENCES "Ballot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClipVote" ADD CONSTRAINT "ClipVote_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "VotingEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClipVote" ADD CONSTRAINT "ClipVote_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClipVote" ADD CONSTRAINT "ClipVote_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "Clip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
