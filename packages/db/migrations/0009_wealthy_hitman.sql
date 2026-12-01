CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer NOT NULL,
	CONSTRAINT "projects_id_uuid_check" CHECK(
    length("projects"."id") = 36
    AND substr("projects"."id", 9, 1) = '-'
    AND substr("projects"."id", 14, 1) = '-'
    AND substr("projects"."id", 19, 1) = '-'
    AND substr("projects"."id", 24, 1) = '-'
    AND lower("projects"."id") NOT GLOB '*[^0-9a-f-]*'
)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_name_key_idx` ON `projects` (`name_key`);--> statement-breakpoint
ALTER TABLE `tasks` ADD `project_id` text REFERENCES projects(id) ON UPDATE cascade ON DELETE set null;--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);