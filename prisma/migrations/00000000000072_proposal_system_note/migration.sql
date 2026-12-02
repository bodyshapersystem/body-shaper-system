-- Optional per-proposal note ("why this system is for you") shown in place of the founder block.
ALTER TABLE "client_proposals" ADD COLUMN IF NOT EXISTS "systemNoteTitle" TEXT;
ALTER TABLE "client_proposals" ADD COLUMN IF NOT EXISTS "systemNoteText" TEXT;
