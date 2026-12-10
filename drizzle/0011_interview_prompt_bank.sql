CREATE TABLE "interview_prompt" (
	"id" text PRIMARY KEY NOT NULL,
	"subject" text NOT NULL,
	"roles" jsonb NOT NULL,
	"q" text NOT NULL,
	"topic" text NOT NULL,
	"role_level" integer NOT NULL,
	"frequency" text NOT NULL,
	"format" text NOT NULL,
	"key_points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"follow_ups" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "interview" ADD COLUMN "prompt_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;