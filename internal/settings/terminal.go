package settings

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/Velarvo/velarvo-desktop/internal/apperr"
)

var ErrInvalidTerminal = apperr.New("SETTINGS_UNSUPPORTED_VALUE", "unsupported terminal settings")

const (
	keyTerminal = "terminal"

	minFontSize      = 8
	maxFontSize      = 32
	minFontWeight    = 100
	maxFontWeight    = 900
	minLineHeight    = 1
	maxLineHeight    = 2
	maxLetterSpacing = 5
	minContrast      = 1
	maxContrast      = 21
	maxScrollback    = 100_000
	maxCustomThemes  = 50
	maxNameLength    = 100
)

type CursorStyle string

const (
	CursorBlock     CursorStyle = "block"
	CursorBar       CursorStyle = "bar"
	CursorUnderline CursorStyle = "underline"
)

type TerminalTheme struct {
	ID                  string     `json:"id"`
	Name                string     `json:"name"`
	Background          string     `json:"background"`
	Foreground          string     `json:"foreground"`
	Cursor              string     `json:"cursor"`
	CursorText          string     `json:"cursorText"`
	SelectionBackground string     `json:"selectionBackground"`
	ANSI                [16]string `json:"ansi"`
}

type Terminal struct {
	ThemeID           string          `json:"themeId"`
	CustomThemes      []TerminalTheme `json:"customThemes"`
	FontFamily        string          `json:"fontFamily"`
	FontSize          float64         `json:"fontSize"`
	FontWeight        int             `json:"fontWeight"`
	FontWeightBold    int             `json:"fontWeightBold"`
	LineHeight        float64         `json:"lineHeight"`
	LetterSpacing     float64         `json:"letterSpacing"`
	BrightBold        bool            `json:"brightBold"`
	MinimumContrast   float64         `json:"minimumContrast"`
	CursorStyle       CursorStyle     `json:"cursorStyle"`
	CursorBlink       bool            `json:"cursorBlink"`
	Scrollback        int             `json:"scrollback"`
	CopyOnSelect      bool            `json:"copyOnSelect"`
	RightClickPaste   bool            `json:"rightClickPaste"`
	ConfirmMultiPaste bool            `json:"confirmMultiPaste"`
	OptionAsMeta      bool            `json:"optionAsMeta"`
}

func defaultTerminal() Terminal {
	return Terminal{
		ThemeID:           "velarvo",
		CustomThemes:      []TerminalTheme{},
		FontFamily:        "JetBrains Mono",
		FontSize:          13,
		FontWeight:        400,
		FontWeightBold:    800,
		LineHeight:        1.2,
		LetterSpacing:     1,
		BrightBold:        true,
		MinimumContrast:   1,
		CursorStyle:       CursorBlock,
		CursorBlink:       true,
		Scrollback:        5000,
		ConfirmMultiPaste: true,
	}
}

func (s *Service) SetTerminal(ctx context.Context, terminal Terminal) (Settings, error) {
	if terminal.CustomThemes == nil {
		terminal.CustomThemes = []TerminalTheme{}
	}
	if !terminal.valid() {
		return Settings{}, ErrInvalidTerminal
	}
	value, err := json.Marshal(terminal)
	if err != nil {
		return Settings{}, fmt.Errorf("encode terminal settings: %w", err)
	}
	if err := s.write(ctx, keyTerminal, string(value)); err != nil {
		return Settings{}, fmt.Errorf("save terminal settings: %w", err)
	}
	return s.Get(ctx)
}

func (s *Service) terminal(ctx context.Context) (Terminal, error) {
	value, err := s.read(ctx, keyTerminal)
	if errors.Is(err, sql.ErrNoRows) {
		return defaultTerminal(), nil
	}
	if err != nil {
		return Terminal{}, fmt.Errorf("read terminal settings: %w", err)
	}

	// fields added in a later version keep their default
	terminal := defaultTerminal()
	if err := json.Unmarshal([]byte(value), &terminal); err != nil || !terminal.valid() {
		return defaultTerminal(), nil //nolint:nilerr // unusable preferences must not block startup
	}
	return terminal, nil
}

func (t *Terminal) valid() bool {
	return validName(t.ThemeID) &&
		validFontFamily(t.FontFamily) &&
		within(t.FontSize, minFontSize, maxFontSize) &&
		validFontWeight(t.FontWeight) && validFontWeight(t.FontWeightBold) &&
		within(t.LineHeight, minLineHeight, maxLineHeight) &&
		within(t.LetterSpacing, 0, maxLetterSpacing) &&
		within(t.MinimumContrast, minContrast, maxContrast) &&
		t.Scrollback >= 0 && t.Scrollback <= maxScrollback &&
		slices.Contains([]CursorStyle{CursorBlock, CursorBar, CursorUnderline}, t.CursorStyle) &&
		t.CustomThemes != nil && len(t.CustomThemes) <= maxCustomThemes &&
		!slices.ContainsFunc(t.CustomThemes, func(theme TerminalTheme) bool { return !theme.valid() })
}

func (t *TerminalTheme) valid() bool {
	colors := append([]string{
		t.Background, t.Foreground, t.Cursor, t.CursorText, t.SelectionBackground,
	}, t.ANSI[:]...)
	return validName(t.ID) && validName(t.Name) &&
		!slices.ContainsFunc(colors, func(color string) bool { return !hexColor.MatchString(color) })
}

var hexColor = regexp.MustCompile(`^#[0-9a-f]{6}$`)

func within(value, low, high float64) bool {
	return value >= low && value <= high
}

func validFontWeight(weight int) bool {
	return weight >= minFontWeight && weight <= maxFontWeight && weight%100 == 0
}

func validName(name string) bool {
	return strings.TrimSpace(name) != "" &&
		utf8.RuneCountInString(name) <= maxNameLength &&
		!strings.ContainsFunc(name, unicode.IsControl)
}

// the name ends up quoted inside a CSS font-family list
func validFontFamily(family string) bool {
	return validName(family) && !strings.ContainsAny(family, `"'\,;{}`)
}
