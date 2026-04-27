package db

import (
	"database/sql"
	_ "modernc.org/sqlite" // registers the "sqlite" driver with database/sql
)

// Connect opens a SQLite file at the given path and runs migrations.
func Connect(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	if err := migrate(db); err != nil {
		return nil, err
	}
	return db, nil
}

// migrate creates the tables if they don't already exist.
func migrate(db *sql.DB) error {
	_, err := db.Exec(`
		CREATE TABLE IF NOT EXISTS users (
			id                 TEXT PRIMARY KEY,
			username           TEXT UNIQUE NOT NULL,
			email              TEXT NOT NULL DEFAULT '',
			password           TEXT NOT NULL,
			email_verified     INTEGER NOT NULL DEFAULT 0,
			email_verification_code TEXT NOT NULL DEFAULT '',
			cf_handle          TEXT NOT NULL DEFAULT '',
			cf_handle_verified INTEGER NOT NULL DEFAULT 0
		);

		CREATE TABLE IF NOT EXISTS rooms (
			id           TEXT PRIMARY KEY,
			owner_id     TEXT NOT NULL,
			guest_id     TEXT NOT NULL DEFAULT '',
			problem_json TEXT NOT NULL DEFAULT '',
			filters_json TEXT NOT NULL DEFAULT '',
			started_at   TEXT NOT NULL DEFAULT '',
			winner       TEXT NOT NULL DEFAULT ''
		);

		CREATE TABLE IF NOT EXISTS friendships (
			id         TEXT PRIMARY KEY,
			from_user  TEXT NOT NULL,
			to_user    TEXT NOT NULL,
			status     TEXT NOT NULL DEFAULT 'pending',
			created_at TEXT NOT NULL DEFAULT '',
			UNIQUE(from_user, to_user)
		);
	`)
	if err != nil {
		return err
	}
	db.Exec(`ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''`)
	db.Exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`)
	db.Exec(`ALTER TABLE users ADD COLUMN email_verification_code TEXT NOT NULL DEFAULT ''`)
	db.Exec(`ALTER TABLE users ADD COLUMN cf_handle_verified INTEGER NOT NULL DEFAULT 0`)
	db.Exec(`ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''`)
	db.Exec(`ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`)
	db.Exec(`ALTER TABLE users ADD COLUMN battles_public INTEGER NOT NULL DEFAULT 1`)
	db.Exec(`ALTER TABLE rooms ADD COLUMN owner_username TEXT NOT NULL DEFAULT ''`)
	db.Exec(`ALTER TABLE rooms ADD COLUMN guest_username TEXT NOT NULL DEFAULT ''`)
	db.Exec(`UPDATE users SET email_verified = 1 WHERE email = ''`)
	_, err = db.Exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email <> ''`)
	return err
}
