package repository

import (
	"database/sql"

	"codeforcesgo/backend/models"
)

type UserRepository interface {
	Create(u *models.User) error
	GetByUsername(username string) (*models.User, error)
	GetByEmail(email string) (*models.User, error)
	GetByID(id string) (*models.User, error)
	UpdateEmailVerification(username string, verified bool, code string) error
	UpdateCFHandle(username, cfHandle string, verified bool) error
	UpdateProfile(username, bio, avatarURL string, battlesPublic bool) error
}

type sqliteUserRepository struct {
	db *sql.DB
}

func NewUserRepository(db *sql.DB) UserRepository {
	return &sqliteUserRepository{db: db}
}

func (r *sqliteUserRepository) Create(u *models.User) error {
	_, err := r.db.Exec(
		`INSERT INTO users (
			id, username, email, password, email_verified, email_verification_code,
			cf_handle, cf_handle_verified
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		u.ID, u.Username, u.Email, u.Password, boolToInt(u.EmailVerified), u.EmailVerificationCode,
		u.CFHandle, boolToInt(u.CFHandleVerified),
	)
	return err
}

func (r *sqliteUserRepository) GetByUsername(username string) (*models.User, error) {
	row := r.db.QueryRow(
		`SELECT id, username, email, password, email_verified, email_verification_code,
			cf_handle, cf_handle_verified, bio, avatar_url, battles_public
		 FROM users WHERE username = ?`, username,
	)
	return scanUser(row)
}

func (r *sqliteUserRepository) GetByEmail(email string) (*models.User, error) {
	row := r.db.QueryRow(
		`SELECT id, username, email, password, email_verified, email_verification_code,
			cf_handle, cf_handle_verified, bio, avatar_url, battles_public
		 FROM users WHERE email = ?`, email,
	)
	return scanUser(row)
}

func (r *sqliteUserRepository) GetByID(id string) (*models.User, error) {
	row := r.db.QueryRow(
		`SELECT id, username, email, password, email_verified, email_verification_code,
			cf_handle, cf_handle_verified, bio, avatar_url, battles_public
		 FROM users WHERE id = ?`, id,
	)
	return scanUser(row)
}

func (r *sqliteUserRepository) UpdateEmailVerification(username string, verified bool, code string) error {
	_, err := r.db.Exec(
		`UPDATE users SET email_verified = ?, email_verification_code = ? WHERE username = ?`,
		boolToInt(verified), code, username,
	)
	return err
}

type scanner interface {
	Scan(dest ...any) error
}

func scanUser(row scanner) (*models.User, error) {
	u := &models.User{}
	var emailVerified, cfVerified, battlesPublic int
	err := row.Scan(
		&u.ID,
		&u.Username,
		&u.Email,
		&u.Password,
		&emailVerified,
		&u.EmailVerificationCode,
		&u.CFHandle,
		&cfVerified,
		&u.Bio,
		&u.AvatarURL,
		&battlesPublic,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	u.EmailVerified = emailVerified == 1
	u.CFHandleVerified = cfVerified == 1
	u.BattlesPublic = battlesPublic == 1
	return u, nil
}

func (r *sqliteUserRepository) UpdateCFHandle(username, cfHandle string, verified bool) error {
	_, err := r.db.Exec(
		`UPDATE users SET cf_handle = ?, cf_handle_verified = ? WHERE username = ?`,
		cfHandle, boolToInt(verified), username,
	)
	return err
}

func (r *sqliteUserRepository) UpdateProfile(username, bio, avatarURL string, battlesPublic bool) error {
	_, err := r.db.Exec(
		`UPDATE users SET bio = ?, avatar_url = ?, battles_public = ? WHERE username = ?`,
		bio, avatarURL, boolToInt(battlesPublic), username,
	)
	return err
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
