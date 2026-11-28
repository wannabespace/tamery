DELETE FROM "workspaces" WHERE "id" IN (
	SELECT "workspace_id" FROM "members"
	GROUP BY "workspace_id"
	HAVING bool_and("user_id" IN (SELECT "id" FROM "users" WHERE "is_anonymous"))
);--> statement-breakpoint
DELETE FROM "users" WHERE "is_anonymous";--> statement-breakpoint
-- squawk-ignore ban-drop-column
ALTER TABLE "users" DROP COLUMN "is_anonymous";
