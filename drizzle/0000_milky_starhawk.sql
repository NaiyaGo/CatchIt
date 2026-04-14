CREATE TYPE "public"."processing_status" AS ENUM('pending', 'processing', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "articles" (
	"id" serial PRIMARY KEY NOT NULL,
	"raw_content_id" integer,
	"simple_title" text NOT NULL,
	"eli5_description" text NOT NULL,
	"jargon_dict" jsonb,
	"pitfalls" jsonb,
	"ttv_metrics" jsonb,
	"diagram_code" text,
	"consensus_score" integer,
	"embedding" vector(1536),
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "articles_raw_content_id_unique" UNIQUE("raw_content_id")
);
--> statement-breakpoint
CREATE TABLE "raw_content" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"sections" jsonb NOT NULL,
	"social_context" jsonb,
	"status" "processing_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "raw_content_external_id_unique" UNIQUE("external_id")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" serial PRIMARY KEY NOT NULL,
	"article_id" integer,
	"title" text NOT NULL,
	"target_audience" text,
	"estimated_minutes" integer,
	"steps" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_raw_content_id_raw_content_id_fk" FOREIGN KEY ("raw_content_id") REFERENCES "public"."raw_content"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;