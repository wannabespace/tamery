ALTER TABLE "chats" ADD COLUMN "last_message_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "chats" ADD COLUMN "waiting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "chats" SET "last_message_at" = "latest"."created_at", "updated_at" = now() FROM (SELECT "chat_id", max("created_at") AS "created_at" FROM "chats_messages" GROUP BY "chat_id") AS "latest" WHERE "latest"."chat_id" = "chats"."id";
