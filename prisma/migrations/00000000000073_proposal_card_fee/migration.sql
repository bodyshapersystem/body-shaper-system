-- 3.9% card processing fee charged on top of a proposal payment (0 = no fee; Zelle never has one).
ALTER TABLE "proposal_checkouts" ADD COLUMN IF NOT EXISTS "cardFeeCents" INTEGER NOT NULL DEFAULT 0;
