CREATE TABLE `loan_terms` (
	`account_id` text PRIMARY KEY NOT NULL,
	`annual_rate` text NOT NULL,
	`interest_vat_rate` text NOT NULL,
	`method` text DEFAULT 'fixed_payment' NOT NULL,
	`payment_minor` integer NOT NULL,
	`term_months` integer,
	`payments_before` integer DEFAULT 0 NOT NULL,
	`pay_from_account_id` text,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`pay_from_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "loan_terms_payments_before" CHECK("loan_terms"."payments_before" >= 0)
);
