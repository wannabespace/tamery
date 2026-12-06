UPDATE "ai_providers" SET "kind" = 'claude' WHERE "kind" = 'anthropic';--> statement-breakpoint
UPDATE "ai_keys" SET "provider" = 'claude' WHERE "provider" = 'anthropic';