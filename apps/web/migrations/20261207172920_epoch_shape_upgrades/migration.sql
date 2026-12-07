CREATE TABLE "store_upgrades" (
	"name" text PRIMARY KEY,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seq" bigint
);
--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "epoch" text DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "store_meta" ADD COLUMN "shape" integer DEFAULT 1 NOT NULL;