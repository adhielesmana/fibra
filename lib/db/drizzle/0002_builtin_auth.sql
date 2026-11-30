CREATE TABLE "fibra_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fibra_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fibra_sessions" ADD CONSTRAINT "fibra_sessions_user_id_fibra_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."fibra_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_sessions_token_idx" ON "fibra_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "fibra_sessions_user_idx" ON "fibra_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "fibra_sessions_expires_idx" ON "fibra_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "fibra_users_email_idx" ON "fibra_users" USING btree ("email");