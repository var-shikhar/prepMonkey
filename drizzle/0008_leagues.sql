CREATE TABLE "league_member" (
	"week" date NOT NULL,
	"user_id" text NOT NULL,
	"tier" integer NOT NULL,
	"cohort" integer NOT NULL,
	"rank" integer,
	"xp" integer,
	"outcome" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "league_member_week_user_id_pk" PRIMARY KEY("week","user_id")
);
--> statement-breakpoint
ALTER TABLE "league_member" ADD CONSTRAINT "league_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "league_member_week_tier_cohort_index" ON "league_member" USING btree ("week","tier","cohort");--> statement-breakpoint
CREATE INDEX "league_member_user_id_week_index" ON "league_member" USING btree ("user_id","week");