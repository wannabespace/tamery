ALTER TABLE "ai_providers" DROP CONSTRAINT "ai_providers_user_id_kind_agent_id_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "ai_providers_tamery_unique" ON "ai_providers" ("user_id") WHERE "kind" = 'tamery';--> statement-breakpoint
CREATE UNIQUE INDEX "ai_providers_agent_unique" ON "ai_providers" ("user_id","agent_id") WHERE "kind" = 'agent';