CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `credit_card_terms` (
	`account_id` text PRIMARY KEY NOT NULL,
	`credit_limit_minor` integer,
	`statement_day` integer NOT NULL,
	`due_day` integer NOT NULL,
	`last4` text,
	`statement_override_minor` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "credit_card_terms_statement_day" CHECK("credit_card_terms"."statement_day" BETWEEN 1 AND 31),
	CONSTRAINT "credit_card_terms_due_day" CHECK("credit_card_terms"."due_day" BETWEEN 1 AND 31)
);
--> statement-breakpoint
ALTER TABLE `accounts` ADD `institution` text;