ALTER TABLE "credit_accounts" ADD COLUMN "auto_top_up_attempt_amount" numeric;--> statement-breakpoint
ALTER TABLE "credit_accounts" ADD COLUMN "auto_top_up_attempt_payment_method_id" text;--> statement-breakpoint
ALTER TABLE "credit_accounts" ADD COLUMN "auto_top_up_checked_at" timestamp with time zone;