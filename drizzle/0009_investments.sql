CREATE TABLE `investment_terms` (
	`account_id` text PRIMARY KEY NOT NULL,
	`track_by` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `transactions` ADD `investment` text;