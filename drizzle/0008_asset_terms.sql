CREATE TABLE `asset_terms` (
	`account_id` text PRIMARY KEY NOT NULL,
	`asset_kind` text NOT NULL,
	`purchase_price_minor` integer,
	`acquired_on` text,
	`linked_loan_id` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`linked_loan_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
