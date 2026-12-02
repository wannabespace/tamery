CREATE TABLE "mcp_servers" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"headers" text NOT NULL,
	"name" text NOT NULL,
	"oauth" text,
	"status" text,
	"tools" text,
	"tools_listed_at" timestamp with time zone,
	"url" text NOT NULL,
	"user_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE INDEX "mcp_servers_user_id_index" ON "mcp_servers" ("user_id");--> statement-breakpoint
ALTER TABLE "mcp_servers" ADD CONSTRAINT "mcp_servers_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;