CREATE TABLE `workflow_revisions` (
	`workflow_id` text NOT NULL,
	`revision` integer NOT NULL,
	`graph` text NOT NULL,
	`config_schema` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`workflow_id`, `revision`),
	FOREIGN KEY (`workflow_id`) REFERENCES `workflows`(`id`) ON UPDATE cascade ON DELETE cascade,
	CONSTRAINT "workflow_revisions_graph_json_check" CHECK(json_valid("workflow_revisions"."graph")),
	CONSTRAINT "workflow_revisions_config_schema_json_check" CHECK(json_valid("workflow_revisions"."config_schema"))
);
--> statement-breakpoint
-- 手改：先把每個 workflow 目前的內容寫成一版，再重建 workflows 拿掉這兩欄
INSERT INTO `workflow_revisions`("workflow_id", "revision", "graph", "config_schema", "created_at") SELECT "id", "revision", "graph", "config_schema", "updated_at" FROM `workflows`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_workflows` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "workflows_id_uuid_check" CHECK(
    length("__new_workflows"."id") = 36
    AND substr("__new_workflows"."id", 9, 1) = '-'
    AND substr("__new_workflows"."id", 14, 1) = '-'
    AND substr("__new_workflows"."id", 19, 1) = '-'
    AND substr("__new_workflows"."id", 24, 1) = '-'
    AND lower("__new_workflows"."id") NOT GLOB '*[^0-9a-f-]*'
)
);
--> statement-breakpoint
INSERT INTO `__new_workflows`("id", "name", "revision", "archived_at", "created_at", "updated_at") SELECT "id", "name", "revision", "archived_at", "created_at", "updated_at" FROM `workflows`;--> statement-breakpoint
DROP TABLE `workflows`;--> statement-breakpoint
ALTER TABLE `__new_workflows` RENAME TO `workflows`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`status` text NOT NULL,
	`pin` integer DEFAULT false NOT NULL,
	`discard` integer DEFAULT false NOT NULL,
	`workflow_id` text NOT NULL,
	`project_id` text,
	`config` text NOT NULL,
	`workflow_revision` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`comfy_prompt_id` text,
	`error_code` text,
	`error_message` text,
	FOREIGN KEY (`workflow_id`) REFERENCES `workflows`(`id`) ON UPDATE cascade ON DELETE restrict,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE cascade ON DELETE set null,
	FOREIGN KEY (`workflow_id`,`workflow_revision`) REFERENCES `workflow_revisions`(`workflow_id`,`revision`) ON UPDATE cascade ON DELETE restrict,
	CONSTRAINT "tasks_id_uuid_check" CHECK(
    length("__new_tasks"."id") = 36
    AND substr("__new_tasks"."id", 9, 1) = '-'
    AND substr("__new_tasks"."id", 14, 1) = '-'
    AND substr("__new_tasks"."id", 19, 1) = '-'
    AND substr("__new_tasks"."id", 24, 1) = '-'
    AND lower("__new_tasks"."id") NOT GLOB '*[^0-9a-f-]*'
),
	CONSTRAINT "tasks_workflow_id_uuid_check" CHECK(
    length("__new_tasks"."workflow_id") = 36
    AND substr("__new_tasks"."workflow_id", 9, 1) = '-'
    AND substr("__new_tasks"."workflow_id", 14, 1) = '-'
    AND substr("__new_tasks"."workflow_id", 19, 1) = '-'
    AND substr("__new_tasks"."workflow_id", 24, 1) = '-'
    AND lower("__new_tasks"."workflow_id") NOT GLOB '*[^0-9a-f-]*'
),
	CONSTRAINT "tasks_config_json_check" CHECK(json_valid("__new_tasks"."config")),
	CONSTRAINT "tasks_status_check" CHECK("__new_tasks"."status" in ('queued', 'running', 'done', 'failed')),
	CONSTRAINT "tasks_flag_exclusive_check" CHECK(not ("__new_tasks"."pin" = 1 and "__new_tasks"."discard" = 1))
);
--> statement-breakpoint
-- 手改：舊版內容沒有保存，每個 task 都接到該 workflow 目前的版本（剛回填的那一版）
INSERT INTO `__new_tasks`("id", "name", "status", "pin", "discard", "workflow_id", "project_id", "config", "workflow_revision", "created_at", "updated_at", "comfy_prompt_id", "error_code", "error_message") SELECT "id", "name", "status", "pin", "discard", "workflow_id", "project_id", "config", (SELECT w."revision" FROM `workflows` w WHERE w."id" = `tasks`."workflow_id"), "created_at", "updated_at", "comfy_prompt_id", "error_code", "error_message" FROM `tasks`;--> statement-breakpoint
DROP TABLE `tasks`;--> statement-breakpoint
ALTER TABLE `__new_tasks` RENAME TO `tasks`;--> statement-breakpoint
CREATE INDEX `tasks_created_at_id_idx` ON `tasks` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `tasks_status_idx` ON `tasks` (`status`);--> statement-breakpoint
CREATE INDEX `tasks_project_id_idx` ON `tasks` (`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_workflow_revision_idx` ON `tasks` (`workflow_id`,`workflow_revision`);--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_comfy_prompt_id_idx` ON `tasks` (`comfy_prompt_id`);