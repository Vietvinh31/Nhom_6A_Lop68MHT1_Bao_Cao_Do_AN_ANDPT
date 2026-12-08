-- NULL means no expiry; existing dated grants and codes remain unchanged.
ALTER TABLE "Entitlement" ALTER COLUMN "expiresAt" DROP NOT NULL;
ALTER TABLE "ActivationCode" ALTER COLUMN "expiresAt" DROP NOT NULL;
ALTER TABLE "ActivationCode" ALTER COLUMN "entitlementDays" DROP NOT NULL;
ALTER TABLE "ActivationCode" ADD CONSTRAINT "activation_days_positive" CHECK ("entitlementDays" IS NULL OR "entitlementDays" > 0);
