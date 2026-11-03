CREATE TABLE `category_corrections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` text NOT NULL,
	`kind` text NOT NULL,
	`description` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`account_id` text NOT NULL,
	`suggested_category_id` text NOT NULL,
	`suggested_confidence` real NOT NULL,
	`model_version` text NOT NULL,
	`final_category_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `transactions` ADD `category_source` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `category_confidence` real;--> statement-breakpoint
ALTER TABLE `transactions` ADD `category_model_version` text;