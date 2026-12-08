CREATE TABLE "auth_oauth_access_token" (
	"id" text PRIMARY KEY,
	"token" text CONSTRAINT "auth_oauth_access_token_token_key" UNIQUE,
	"client_id" text NOT NULL,
	"session_id" text,
	"user_id" text,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" jsonb,
	"requested_user_info_claims" jsonb,
	"refresh_id" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone,
	"revoked" timestamp with time zone,
	"confirmation" jsonb,
	"scopes" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_client" (
	"id" text PRIMARY KEY,
	"client_id" text NOT NULL CONSTRAINT "auth_oauth_client_client_id_key" UNIQUE,
	"client_secret" text,
	"client_discovery_id" text,
	"disabled" boolean,
	"skip_consent" boolean,
	"enable_end_session" boolean,
	"subject_type" text,
	"scopes" jsonb,
	"client_credentials_scopes" jsonb,
	"user_id" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone,
	"name" text,
	"uri" text,
	"icon" text,
	"contacts" jsonb,
	"tos" text,
	"policy" text,
	"software_id" text,
	"software_version" text,
	"software_statement" text,
	"redirect_uris" jsonb NOT NULL,
	"post_logout_redirect_uris" jsonb,
	"backchannel_logout_uri" text,
	"backchannel_logout_session_required" boolean,
	"token_endpoint_auth_method" text,
	"application_type" text,
	"jwks" text,
	"jwks_uri" text,
	"grant_types" jsonb,
	"response_types" jsonb,
	"require_pkce" boolean,
	"dpop_bound_access_tokens" boolean,
	"reference_id" text,
	"metadata" jsonb
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_client_assertion" (
	"id" text PRIMARY KEY,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_client_resource" (
	"id" text PRIMARY KEY,
	"client_id" text NOT NULL,
	"resource_id" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_consent" (
	"id" text PRIMARY KEY,
	"client_id" text NOT NULL,
	"user_id" text,
	"reference_id" text,
	"resources" jsonb,
	"requested_user_info_claims" jsonb,
	"scopes" jsonb NOT NULL,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_refresh_token" (
	"id" text PRIMARY KEY,
	"token" text NOT NULL CONSTRAINT "auth_oauth_refresh_token_token_key" UNIQUE,
	"client_id" text NOT NULL,
	"session_id" text,
	"user_id" text NOT NULL,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" jsonb,
	"requested_user_info_claims" jsonb,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone,
	"revoked" timestamp with time zone,
	"rotated_at" timestamp with time zone,
	"rotation_replay_response" text,
	"rotation_replay_expires_at" timestamp with time zone,
	"auth_time" timestamp with time zone,
	"confirmation" jsonb,
	"scopes" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_oauth_resource" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL CONSTRAINT "auth_oauth_resource_identifier_key" UNIQUE,
	"name" text NOT NULL,
	"access_token_ttl" integer,
	"refresh_token_ttl" integer,
	"signing_algorithm" text,
	"signing_key_id" text,
	"allowed_scopes" jsonb,
	"custom_claims" jsonb,
	"dpop_bound_access_tokens_required" boolean,
	"disabled" boolean,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone,
	"policy_version" integer,
	"metadata" jsonb
);
--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_client" ON "auth_oauth_access_token" ("client_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_session" ON "auth_oauth_access_token" ("session_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_user" ON "auth_oauth_access_token" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_code" ON "auth_oauth_access_token" ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_refresh" ON "auth_oauth_access_token" ("refresh_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_access_token_expires" ON "auth_oauth_access_token" ("expires_at");--> statement-breakpoint
CREATE INDEX "auth_oauth_client_user" ON "auth_oauth_client" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_client_created" ON "auth_oauth_client" ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_oauth_client_resource_pair" ON "auth_oauth_client_resource" ("client_id","resource_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_client_resource_resource" ON "auth_oauth_client_resource" ("resource_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_consent_client" ON "auth_oauth_consent" ("client_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_consent_user" ON "auth_oauth_consent" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_refresh_token_client" ON "auth_oauth_refresh_token" ("client_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_refresh_token_session" ON "auth_oauth_refresh_token" ("session_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_refresh_token_user" ON "auth_oauth_refresh_token" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_refresh_token_code" ON "auth_oauth_refresh_token" ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "auth_oauth_refresh_token_expires" ON "auth_oauth_refresh_token" ("expires_at");--> statement-breakpoint
ALTER TABLE "auth_oauth_access_token" ADD CONSTRAINT "auth_oauth_access_token_naGWi3hIwfxW_fkey" FOREIGN KEY ("client_id") REFERENCES "auth_oauth_client"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_access_token" ADD CONSTRAINT "auth_oauth_access_token_session_id_auth_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_session"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "auth_oauth_access_token" ADD CONSTRAINT "auth_oauth_access_token_user_id_auth_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_access_token" ADD CONSTRAINT "auth_oauth_access_token_QVDqdup4UBCC_fkey" FOREIGN KEY ("refresh_id") REFERENCES "auth_oauth_refresh_token"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_client" ADD CONSTRAINT "auth_oauth_client_user_id_auth_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_client_resource" ADD CONSTRAINT "auth_oauth_client_resource_V3cS6twcRIpS_fkey" FOREIGN KEY ("client_id") REFERENCES "auth_oauth_client"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_client_resource" ADD CONSTRAINT "auth_oauth_client_resource_fHMpUNxGXloK_fkey" FOREIGN KEY ("resource_id") REFERENCES "auth_oauth_resource"("identifier") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_consent" ADD CONSTRAINT "auth_oauth_consent_client_id_auth_oauth_client_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "auth_oauth_client"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_consent" ADD CONSTRAINT "auth_oauth_consent_user_id_auth_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_refresh_token" ADD CONSTRAINT "auth_oauth_refresh_token_UbPvdcQS9AKh_fkey" FOREIGN KEY ("client_id") REFERENCES "auth_oauth_client"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_oauth_refresh_token" ADD CONSTRAINT "auth_oauth_refresh_token_session_id_auth_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_session"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "auth_oauth_refresh_token" ADD CONSTRAINT "auth_oauth_refresh_token_user_id_auth_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_user"("id") ON DELETE CASCADE;