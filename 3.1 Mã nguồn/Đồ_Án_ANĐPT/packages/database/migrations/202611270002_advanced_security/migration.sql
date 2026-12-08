-- AlterTable
ALTER TABLE "PlaybackSession" ADD COLUMN     "fingerprintId" TEXT,
ADD COLUMN     "loginSessionId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "totpPendingSecret" TEXT;

-- AlterTable
ALTER TABLE "UserSession" ADD COLUMN     "deviceId" TEXT;

-- CreateTable
CREATE TABLE "UserDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "UserDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityPolicy" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "maxPlaybackSessions" INTEGER NOT NULL DEFAULT 2,
    "watermarkOpacity" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecurityPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FingerprintRecord" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'DCT_PAIR_V1',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "mediaPrefix" TEXT,
    "kid" TEXT,
    "encryptedKey" TEXT,
    "metrics" JSONB,
    "error" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "FingerprintRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WatermarkRecord" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'DCT_PAIR_V1',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "metrics" JSONB,
    "error" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "WatermarkRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TracingInvestigation" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "sourcePath" TEXT,
    "sourceSha256" TEXT,
    "extractedCode" TEXT,
    "fingerprintId" TEXT,
    "sessionCode" TEXT,
    "result" JSONB,
    "error" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,

    CONSTRAINT "TracingInvestigation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityReport" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "importedBy" TEXT NOT NULL,

    CONSTRAINT "SecurityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityTestCase" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "module" TEXT NOT NULL,

    CONSTRAINT "SecurityTestCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityTestResult" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SecurityTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VulnerabilityReport" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "remediation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "retestResultId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VulnerabilityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "userId" TEXT,
    "ipHash" TEXT,
    "detail" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserDevice_userId_tokenHash_key" ON "UserDevice"("userId", "tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "FingerprintRecord_code_key" ON "FingerprintRecord"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FingerprintRecord_kid_key" ON "FingerprintRecord"("kid");

-- CreateIndex
CREATE UNIQUE INDEX "FingerprintRecord_userId_episodeId_key" ON "FingerprintRecord"("userId", "episodeId");

-- CreateIndex
CREATE UNIQUE INDEX "SecurityReport_digest_key" ON "SecurityReport"("digest");

-- CreateIndex
CREATE UNIQUE INDEX "SecurityTestCase_key_key" ON "SecurityTestCase"("key");

-- CreateIndex
CREATE UNIQUE INDEX "SecurityTestResult_caseId_reportId_key" ON "SecurityTestResult"("caseId", "reportId");

-- CreateIndex
CREATE INDEX "SecurityEvent_kind_createdAt_idx" ON "SecurityEvent"("kind", "createdAt");

-- AddForeignKey
ALTER TABLE "UserSession" ADD CONSTRAINT "UserSession_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "UserDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaybackSession" ADD CONSTRAINT "PlaybackSession_loginSessionId_fkey" FOREIGN KEY ("loginSessionId") REFERENCES "UserSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaybackSession" ADD CONSTRAINT "PlaybackSession_fingerprintId_fkey" FOREIGN KEY ("fingerprintId") REFERENCES "FingerprintRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserDevice" ADD CONSTRAINT "UserDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FingerprintRecord" ADD CONSTRAINT "FingerprintRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FingerprintRecord" ADD CONSTRAINT "FingerprintRecord_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "Episode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TracingInvestigation" ADD CONSTRAINT "TracingInvestigation_fingerprintId_fkey" FOREIGN KEY ("fingerprintId") REFERENCES "FingerprintRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecurityTestResult" ADD CONSTRAINT "SecurityTestResult_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "SecurityTestCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecurityTestResult" ADD CONSTRAINT "SecurityTestResult_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "SecurityReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VulnerabilityReport" ADD CONSTRAINT "VulnerabilityReport_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "SecurityReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VulnerabilityReport" ADD CONSTRAINT "VulnerabilityReport_retestResultId_fkey" FOREIGN KEY ("retestResultId") REFERENCES "SecurityTestResult"("id") ON DELETE SET NULL ON UPDATE CASCADE;
