ALTER TABLE settings RENAME COLUMN default_due_days TO previous_default_due_days;
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN default_due_days integer NOT NULL DEFAULT 7;
--> statement-breakpoint
UPDATE settings SET default_due_days = previous_default_due_days
WHERE previous_default_due_days <> default_due_days;
--> statement-breakpoint
ALTER TABLE settings DROP COLUMN previous_default_due_days;
