CREATE TABLE "ai_providers" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"agent_id" text,
	"base_url" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"family" text,
	"key" text,
	"kind" text NOT NULL,
	"model" text,
	"name" text,
	"position" integer NOT NULL,
	"status" text,
	"status_at" timestamp with time zone,
	"user_id" uuid NOT NULL,
	CONSTRAINT "ai_providers_user_id_kind_agent_id_unique" UNIQUE NULLS NOT DISTINCT("user_id","kind","agent_id")
);
--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
INSERT INTO "ai_providers" ("id", "created_at", "enabled", "key", "kind", "position", "user_id") SELECT "id", "created_at", "enabled", "key", "provider", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at") - 1, "user_id" FROM "ai_keys";--> statement-breakpoint
INSERT INTO "ai_providers" ("id", "enabled", "kind", "position", "user_id") SELECT uuidv7(), NOT bool_or("enabled"), 'tamery', count(*), "user_id" FROM "ai_keys" GROUP BY "user_id";