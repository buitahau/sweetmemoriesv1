CREATE TABLE "template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"definition" jsonb DEFAULT '{"version":1,"wrapper":{"classes":"","css":"","compiledCss":"","script":""},"blocks":[]}'::jsonb NOT NULL,
	"check_result" jsonb,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"submitted_at" timestamp,
	CONSTRAINT "template_status_check" CHECK ("template"."status" in ('draft', 'in_review', 'approved', 'rejected')),
	CONSTRAINT "template_name_check" CHECK (char_length("template"."name") between 1 and 80),
	CONSTRAINT "template_description_check" CHECK (char_length("template"."description") <= 500)
);
--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "template_updated_at_idx" ON "template" USING btree ("updated_at");