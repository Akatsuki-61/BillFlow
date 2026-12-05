ALTER TABLE catalog_items ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX catalog_items_trashed_at_idx ON catalog_items (trashed_at);
--> statement-breakpoint
ALTER TABLE expenses ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX expenses_trashed_at_idx ON expenses (trashed_at);
--> statement-breakpoint
ALTER TABLE vendors ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX vendors_trashed_at_idx ON vendors (trashed_at);
--> statement-breakpoint
ALTER TABLE work_orders ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX work_orders_trashed_at_idx ON work_orders (trashed_at);
--> statement-breakpoint
ALTER TABLE quotes ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX quotes_trashed_at_idx ON quotes (trashed_at);
--> statement-breakpoint
ALTER TABLE recurring_rules ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX recurring_rules_trashed_at_idx ON recurring_rules (trashed_at);
