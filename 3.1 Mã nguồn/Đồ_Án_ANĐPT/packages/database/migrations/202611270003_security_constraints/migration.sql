-- Idempotent because older local installs installed this constraint via a setup script.
CREATE UNIQUE INDEX IF NOT EXISTS access_request_pending_unique ON "AccessRequest" ("userId", "movieId") WHERE status = 'PENDING';
ALTER TABLE "SecurityPolicy" ADD CONSTRAINT "SecurityPolicy_limits_check" CHECK ("maxPlaybackSessions" BETWEEN 1 AND 5 AND "watermarkOpacity" BETWEEN 0.2 AND 0.8);
