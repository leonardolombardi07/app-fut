CREATE TABLE "store_limits" (
	"caller" text,
	"window_start" timestamp with time zone,
	"count" integer NOT NULL,
	CONSTRAINT "store_limits_pkey" PRIMARY KEY("caller","window_start")
);
--> statement-breakpoint
ALTER TABLE "store_commands" ADD COLUMN "channel" text;--> statement-breakpoint
ALTER TABLE "store_commands" ADD COLUMN "client" text;