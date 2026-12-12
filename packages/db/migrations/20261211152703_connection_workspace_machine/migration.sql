ALTER TABLE "connections" ADD COLUMN "workspace_machine_id" uuid;--> statement-breakpoint
CREATE INDEX "connections_workspace_machine_id_index" ON "connections" ("workspace_machine_id");