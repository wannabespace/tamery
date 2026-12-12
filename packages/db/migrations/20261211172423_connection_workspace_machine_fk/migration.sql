UPDATE "connections" SET "workspace_machine_id" = NULL WHERE "workspace_machine_id" IS NOT NULL AND "workspace_machine_id" NOT IN (SELECT "id" FROM "machines");--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_workspace_machine_id_machines_id_fkey" FOREIGN KEY ("workspace_machine_id") REFERENCES "machines"("id") ON DELETE SET NULL;
