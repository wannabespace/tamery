-- squawk-ignore renaming-table
ALTER TABLE "ai_keys" RENAME TO "ai_providers";--> statement-breakpoint
-- squawk-ignore renaming-column
ALTER TABLE "ai_providers" RENAME COLUMN "provider" TO "kind";--> statement-breakpoint
ALTER TABLE "ai_providers" DROP CONSTRAINT "ai_keys_user_id_provider_unique";--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "agent_id" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "base_url" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "family" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "position" integer;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "status" text;--> statement-breakpoint
ALTER TABLE "ai_providers" ADD COLUMN "status_at" timestamp with time zone;--> statement-breakpoint
UPDATE "ai_providers" SET "position" = "ranked"."position" FROM (SELECT "id", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at") - 1 AS "position" FROM "ai_providers") AS "ranked" WHERE "ai_providers"."id" = "ranked"."id";--> statement-breakpoint
ALTER TABLE "ai_providers" ALTER COLUMN "key" DROP NOT NULL;--> statement-breakpoint
INSERT INTO "ai_providers" ("id", "kind", "enabled", "position", "user_id") SELECT uuidv7(), 'tamery', NOT bool_or("enabled"), count(*), "user_id" FROM "ai_providers" GROUP BY "user_id";--> statement-breakpoint
-- squawk-ignore adding-not-nullable-field
ALTER TABLE "ai_providers" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-column
ALTER TABLE "chats" DROP COLUMN "agent";--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_user_id_kind_agent_id_unique" UNIQUE NULLS NOT DISTINCT("user_id","kind","agent_id");
