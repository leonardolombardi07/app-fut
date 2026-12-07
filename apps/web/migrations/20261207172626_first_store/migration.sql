CREATE TABLE "store_changes" (
	"seq" bigint PRIMARY KEY,
	"origin" text,
	"resources" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_commands" (
	"seq" bigint PRIMARY KEY,
	"command_id" text NOT NULL,
	"name" text NOT NULL,
	"actor" text,
	"at" timestamp with time zone NOT NULL,
	"body" text NOT NULL,
	"minted" text NOT NULL,
	"request_id" text,
	"duration_ms" integer
);
--> statement-breakpoint
CREATE TABLE "store_events" (
	"id" bigserial PRIMARY KEY,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"request_id" text,
	"trace_id" text,
	"actor" text,
	"client_id" text,
	"route" text,
	"command" text,
	"command_id" text,
	"status" integer,
	"code" text,
	"message" text,
	"detail" text
);
--> statement-breakpoint
CREATE TABLE "store_files" (
	"id" text PRIMARY KEY,
	"content_type" text NOT NULL,
	"bytes" bytea NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_meta" (
	"id" integer PRIMARY KEY,
	"seq" bigint NOT NULL,
	CONSTRAINT "store_meta_id_check" CHECK ("id" = 1)
);
--> statement-breakpoint
CREATE TABLE "store_rows" (
	"resource" text,
	"key" text,
	"data" text,
	"gone" boolean DEFAULT false NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "store_rows_pkey" PRIMARY KEY("resource","key")
);
--> statement-breakpoint
CREATE TABLE "store_sessions" (
	"token_hash" text PRIMARY KEY,
	"player_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "store_commands_at" ON "store_commands" ("at");--> statement-breakpoint
CREATE INDEX "store_commands_request" ON "store_commands" ("request_id");--> statement-breakpoint
CREATE INDEX "store_events_at" ON "store_events" ("at");--> statement-breakpoint
CREATE INDEX "store_events_request" ON "store_events" ("request_id");--> statement-breakpoint
CREATE INDEX "store_events_client" ON "store_events" ("client_id","at");--> statement-breakpoint
CREATE INDEX "store_rows_seq" ON "store_rows" ("seq");--> statement-breakpoint
INSERT INTO "store_meta" ("id", "seq") VALUES (1, 0) ON CONFLICT ("id") DO NOTHING;
