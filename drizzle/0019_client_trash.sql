ALTER TABLE clients ADD COLUMN trashed_at text;
--> statement-breakpoint
CREATE INDEX clients_trashed_at_idx ON clients (trashed_at);
