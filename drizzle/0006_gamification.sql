CREATE TABLE "daily_answer" (
	"user_id" text NOT NULL,
	"exam_id" text NOT NULL,
	"day" date NOT NULL,
	"question_id" text NOT NULL,
	"selected" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_answer_user_id_exam_id_day_pk" PRIMARY KEY("user_id","exam_id","day")
);
--> statement-breakpoint
CREATE TABLE "streak_freeze" (
	"user_id" text NOT NULL,
	"day" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "streak_freeze_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "streak_freezes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "seen_announcements" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_answer" ADD CONSTRAINT "daily_answer_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_answer" ADD CONSTRAINT "daily_answer_exam_id_exam_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exam"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_answer" ADD CONSTRAINT "daily_answer_question_id_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."question"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_freeze" ADD CONSTRAINT "streak_freeze_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "daily_answer_exam_id_day_index" ON "daily_answer" USING btree ("exam_id","day");--> statement-breakpoint
CREATE INDEX "attempt_exam_id_kind_status_finished_at_index" ON "attempt" USING btree ("exam_id","kind","status","finished_at");