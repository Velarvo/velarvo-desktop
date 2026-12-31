package settings

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/Velarvo/velarvo-desktop/internal/apperr"
)

var ErrUnsupportedLanguage = apperr.New("SETTINGS_UNSUPPORTED_VALUE", "unsupported language")

type Language string

const (
	English Language = "en"
	Czech   Language = "cs"
)

const keyLanguage = "ui.language"

type Settings struct {
	Language Language `json:"language"`
	Terminal Terminal `json:"terminal"`
}

type Service struct {
	db *sql.DB
}

func NewService(db *sql.DB) *Service {
	return &Service{db: db}
}

func (s *Service) Get(ctx context.Context) (Settings, error) {
	value, err := s.read(ctx, keyLanguage)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return Settings{}, fmt.Errorf("read language: %w", err)
	}

	language := Language(value)
	if language != Czech {
		language = English
	}

	terminal, err := s.terminal(ctx)
	if err != nil {
		return Settings{}, err
	}
	return Settings{Language: language, Terminal: terminal}, nil
}

func (s *Service) SetLanguage(ctx context.Context, language Language) (Settings, error) {
	if language != English && language != Czech {
		return Settings{}, ErrUnsupportedLanguage
	}
	if err := s.write(ctx, keyLanguage, string(language)); err != nil {
		return Settings{}, fmt.Errorf("save language: %w", err)
	}
	return s.Get(ctx)
}

func (s *Service) read(ctx context.Context, key string) (string, error) {
	var value string
	err := s.db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&value)
	return value, err
}

func (s *Service) write(ctx context.Context, key, value string) error {
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}
