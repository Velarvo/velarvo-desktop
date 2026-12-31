package settings

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strconv"
	"strings"

	"github.com/Velarvo/velarvo-desktop/internal/apperr"
)

var (
	ErrImportUnreadable = apperr.New("SETTINGS_IMPORT_UNREADABLE", "terminal config is not a readable text file")
	ErrImportEmpty      = apperr.New("SETTINGS_IMPORT_EMPTY", "terminal config has nothing to import")
)

const (
	maxConfigSize  = 1 << 20 // 1 MiB
	maxConfigFiles = 32
)

type TerminalApp string

const (
	Kitty   TerminalApp = "kitty"
	Ghostty TerminalApp = "ghostty"
)

type TerminalConfigFile struct {
	App  TerminalApp `json:"app"`
	Path string      `json:"path"`
}

// TerminalImport leaves a field nil when the config does not set it.
type TerminalImport struct {
	Theme           *TerminalTheme `json:"theme"`
	FontFamily      *string        `json:"fontFamily"`
	FontSize        *float64       `json:"fontSize"`
	LineHeight      *float64       `json:"lineHeight"`
	MinimumContrast *float64       `json:"minimumContrast"`
	CursorStyle     *CursorStyle   `json:"cursorStyle"`
	CursorBlink     *bool          `json:"cursorBlink"`
	Scrollback      *int           `json:"scrollback"`
	CopyOnSelect    *bool          `json:"copyOnSelect"`
	OptionAsMeta    *bool          `json:"optionAsMeta"`
	Skipped         []string       `json:"skipped"`
}

func (s *Service) FindTerminalConfigs() []TerminalConfigFile {
	found := []TerminalConfigFile{}
	for _, app := range []TerminalApp{Kitty, Ghostty} {
		for _, path := range configCandidates(app) {
			file := TerminalConfigFile{App: app, Path: path}
			info, err := os.Stat(path)
			if err == nil && info.Mode().IsRegular() && info.Size() > 0 && !slices.Contains(found, file) {
				found = append(found, file)
			}
		}
	}
	return found
}

func (s *Service) ReadTerminalConfig(path string) (TerminalImport, error) {
	if !filepath.IsAbs(path) {
		return TerminalImport{}, ErrImportUnreadable
	}
	path = filepath.Clean(path)
	content, err := readConfig(path)
	if err != nil {
		return TerminalImport{}, err
	}

	p := newConfigParser(detectApp(content), path)
	p.parse(path, content)
	return p.finish()
}

func configCandidates(app TerminalApp) []string {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil
	}
	xdg := configHome(home)

	if app == Kitty {
		paths := []string{
			filepath.Join(xdg, "kitty", "kitty.conf"),
			filepath.Join(home, ".config", "kitty", "kitty.conf"),
		}
		if dir := os.Getenv("KITTY_CONFIG_DIRECTORY"); dir != "" {
			paths = append([]string{filepath.Join(dir, "kitty.conf")}, paths...)
		}
		if runtime.GOOS == "darwin" {
			paths = append(paths, filepath.Join(home, "Library", "Preferences", "kitty", "kitty.conf"))
		}
		return paths
	}

	dirs := []string{filepath.Join(xdg, "ghostty")}
	if runtime.GOOS == "darwin" {
		dirs = append([]string{filepath.Join(home, "Library", "Application Support", "com.mitchellh.ghostty")}, dirs...)
	}
	var paths []string
	for _, dir := range dirs {
		paths = append(paths, filepath.Join(dir, "config.ghostty"), filepath.Join(dir, "config"))
	}
	return paths
}

func configHome(home string) string {
	if xdg := os.Getenv("XDG_CONFIG_HOME"); filepath.IsAbs(xdg) {
		return xdg
	}
	return filepath.Join(home, ".config")
}

func readConfig(path string) ([]byte, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, fmt.Errorf("stat terminal config: %w", err)
	}
	if !info.Mode().IsRegular() || info.Size() > maxConfigSize {
		return nil, ErrImportUnreadable
	}

	file, err := os.Open(path) //nolint:gosec // the user picks the config to import
	if err != nil {
		return nil, fmt.Errorf("open terminal config: %w", err)
	}
	defer func() { _ = file.Close() }()

	content, err := io.ReadAll(io.LimitReader(file, maxConfigSize))
	if err != nil {
		return nil, fmt.Errorf("read terminal config: %w", err)
	}
	if bytes.IndexByte(content, 0) >= 0 {
		return nil, ErrImportUnreadable
	}
	return content, nil
}

var ghosttyLine = regexp.MustCompile(`^[a-z0-9-]+\s*=`)

func detectApp(content []byte) TerminalApp {
	for line := range strings.Lines(string(content)) {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if ghosttyLine.MatchString(line) {
			return Ghostty
		}
		return Kitty
	}
	return Kitty
}

type configParser struct {
	app     TerminalApp
	result  TerminalImport
	theme   TerminalTheme
	base    TerminalTheme
	colored bool
	seen    map[string]bool
}

func newConfigParser(app TerminalApp, path string) *configParser {
	name := strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	if name == "" || name == "config" || name == "kitty" {
		name = map[TerminalApp]string{Kitty: "Kitty", Ghostty: "Ghostty"}[app]
	}
	p := &configParser{
		app:    app,
		result: TerminalImport{Skipped: []string{}},
		base:   appDefaultTheme(app),
		seen:   make(map[string]bool),
	}
	p.theme.Name = name
	return p
}

func (p *configParser) parse(path string, content []byte) {
	if p.seen[path] || len(p.seen) >= maxConfigFiles {
		return
	}
	p.seen[path] = true

	var deferred []string
	scanner := bufio.NewScanner(bytes.NewReader(content))
	scanner.Buffer(nil, maxConfigSize+1)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if name, ok := strings.CutPrefix(line, "## name:"); ok {
			p.theme.Name = strings.TrimSpace(name)
		}
		key, value, ok := p.split(line)
		if !ok {
			continue
		}
		switch {
		case p.app == Kitty && key == "include":
			p.include(path, value)
		case p.app == Ghostty && key == "config-file":
			deferred = append(deferred, value)
		case !p.apply(key, value):
			p.skip(key)
		}
	}
	// ghostty reads linked files after the file that names them
	for _, value := range deferred {
		p.include(path, value)
	}
}

func (p *configParser) split(line string) (key, value string, ok bool) {
	if line == "" || strings.HasPrefix(line, "#") {
		return "", "", false
	}
	if p.app == Ghostty {
		key, value, ok = strings.Cut(line, "=")
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		return key, strings.Trim(value, `"`), ok && value != ""
	}
	key, value, ok = strings.Cut(strings.ReplaceAll(line, "\t", " "), " ")
	return key, strings.TrimSpace(value), ok
}

func (p *configParser) include(from, target string) {
	optional := strings.HasPrefix(target, "?")
	target = strings.Trim(strings.TrimPrefix(target, "?"), `"`)
	if rest, ok := strings.CutPrefix(target, "~/"); ok {
		if home, err := os.UserHomeDir(); err == nil {
			target = filepath.Join(home, rest)
		}
	}
	if !filepath.IsAbs(target) {
		target = filepath.Join(filepath.Dir(from), target)
	}
	target = filepath.Clean(target)
	content, err := readConfig(target)
	if err != nil {
		if !optional {
			p.skip(filepath.Base(target))
		}
		return
	}
	p.parse(target, content)
}

func (p *configParser) skip(key string) {
	if !slices.Contains(p.result.Skipped, key) {
		p.result.Skipped = append(p.result.Skipped, key)
	}
}

func (p *configParser) finish() (TerminalImport, error) {
	if p.colored {
		theme := p.theme
		fill(&theme.Background, p.base.Background)
		fill(&theme.Foreground, p.base.Foreground)
		fill(&theme.Cursor, theme.Foreground)
		fill(&theme.CursorText, theme.Background)
		fill(&theme.SelectionBackground, p.base.SelectionBackground)
		for i := range theme.ANSI {
			fill(&theme.ANSI[i], p.base.ANSI[i])
		}
		if !validName(theme.Name) {
			theme.Name = string(p.app)
		}
		theme.ID = "imported"
		p.result.Theme = &theme
	}

	r := &p.result
	if r.Theme == nil && r.FontFamily == nil && r.FontSize == nil && r.LineHeight == nil &&
		r.MinimumContrast == nil && r.CursorStyle == nil && r.CursorBlink == nil &&
		r.Scrollback == nil && r.CopyOnSelect == nil && r.OptionAsMeta == nil {
		return TerminalImport{}, ErrImportEmpty
	}
	return p.result, nil
}

func fill(target *string, fallback string) {
	if *target == "" {
		*target = fallback
	}
}

func (p *configParser) apply(key, value string) bool {
	if handled, ok := p.applyColor(key, value); handled {
		return ok
	}
	if p.app == Kitty {
		return p.applyKitty(key, value)
	}
	return p.applyGhostty(key, value)
}

func (p *configParser) applyColor(key, value string) (handled, ok bool) {
	var target *string
	switch strings.ReplaceAll(key, "_", "-") {
	case "background":
		target = &p.theme.Background
	case "foreground":
		target = &p.theme.Foreground
	case "cursor", "cursor-color":
		target = &p.theme.Cursor
	case "cursor-text", "cursor-text-color":
		target = &p.theme.CursorText
	case "selection-background":
		target = &p.theme.SelectionBackground
	case "palette":
		index, color, _ := strings.Cut(value, "=")
		return true, p.setANSI(strings.TrimSpace(index), strings.TrimSpace(color))
	default:
		index, isIndexed := strings.CutPrefix(key, "color")
		if _, err := strconv.Atoi(index); !isIndexed || err != nil {
			return false, false
		}
		return true, p.setANSI(index, value)
	}

	if value == "none" || value == "background" {
		return true, true
	}
	color, ok := parseColor(value)
	if ok {
		*target = color
		p.colored = true
	}
	return true, ok
}

func (p *configParser) setANSI(index, value string) bool {
	i, err := strconv.Atoi(index)
	color, ok := parseColor(value)
	if err != nil || !ok || i < 0 || i >= len(p.theme.ANSI) {
		return false
	}
	p.theme.ANSI[i] = color
	p.colored = true
	return true
}

func parseColor(value string) (string, bool) {
	hex := strings.ToLower(strings.TrimPrefix(value, "#"))
	if len(hex) == 3 {
		hex = string([]byte{hex[0], hex[0], hex[1], hex[1], hex[2], hex[2]})
	}
	color := "#" + hex
	return color, hexColor.MatchString(color)
}

func (p *configParser) applyKitty(key, value string) bool {
	r := &p.result
	switch key {
	case "font_family":
		if match := kittyFamily.FindStringSubmatch(value); match != nil {
			value = match[1] + match[2]
		}
		return setFontFamily(r, value)
	case "font_size":
		return setNumber(&r.FontSize, value, minFontSize, maxFontSize)
	case "modify_font":
		percent, ok := strings.CutPrefix(value, "cell_height ")
		return ok && setLineHeight(r, percent, 0)
	case "cursor_shape":
		return setCursorStyle(r, value)
	case "cursor_blink_interval":
		first, _, _ := strings.Cut(value, " ")
		interval, err := strconv.ParseFloat(first, 64)
		if err != nil {
			return false
		}
		blink := interval != 0
		r.CursorBlink = &blink
		return true
	case "scrollback_lines":
		lines, err := strconv.Atoi(value)
		if err != nil {
			return false
		}
		if lines < 0 || lines > maxScrollback {
			lines = maxScrollback
		}
		r.Scrollback = &lines
		return true
	case "copy_on_select":
		return setBool(&r.CopyOnSelect, value)
	case "macos_option_as_alt":
		return setBool(&r.OptionAsMeta, value)
	}
	return false
}

var kittyFamily = regexp.MustCompile(`\bfamily=(?:"([^"]+)"|(\S+))`)

func (p *configParser) applyGhostty(key, value string) bool {
	r := &p.result
	switch key {
	case "theme":
		return p.applyGhosttyTheme(value)
	case "font-family":
		// repeated families are fallbacks, the first one is the main font
		return r.FontFamily != nil || setFontFamily(r, value)
	case "font-size":
		return setNumber(&r.FontSize, value, minFontSize, maxFontSize)
	case "adjust-cell-height":
		return setLineHeight(r, value, 1)
	case "minimum-contrast":
		return setNumber(&r.MinimumContrast, value, minContrast, maxContrast)
	case "cursor-style":
		return setCursorStyle(r, value)
	case "cursor-style-blink":
		return setBool(&r.CursorBlink, value)
	case "copy-on-select":
		return setBool(&r.CopyOnSelect, value)
	case "macos-option-as-alt":
		return setBool(&r.OptionAsMeta, value)
	}
	return false
}

// colors from the theme only fill in for ones the config sets itself
func (p *configParser) applyGhosttyTheme(value string) bool {
	name := value
	for part := range strings.SplitSeq(value, ",") {
		if dark, ok := strings.CutPrefix(strings.TrimSpace(part), "dark:"); ok {
			name = strings.TrimSpace(dark)
		}
	}
	path, ok := findGhosttyTheme(name)
	if !ok {
		return false
	}
	content, err := readConfig(path)
	if err != nil {
		return false
	}

	theme := newConfigParser(Ghostty, path)
	for line := range strings.Lines(string(content)) {
		if key, color, valid := theme.split(strings.TrimSpace(line)); valid {
			theme.applyColor(key, color)
		}
	}
	if !theme.colored {
		return false
	}
	result, err := theme.finish()
	if err != nil {
		return false
	}
	p.base = *result.Theme
	fill(&p.theme.Cursor, p.base.Cursor)
	fill(&p.theme.CursorText, p.base.CursorText)
	p.theme.Name = filepath.Base(path)
	p.colored = true
	return true
}

func findGhosttyTheme(name string) (string, bool) {
	if filepath.IsAbs(name) {
		return filepath.Clean(name), true
	}
	if name == "" || name != filepath.Base(name) || name == ".." {
		return "", false
	}

	dirs := []string{
		"/Applications/Ghostty.app/Contents/Resources/ghostty/themes",
		"/usr/share/ghostty/themes",
		"/usr/local/share/ghostty/themes",
	}
	if home, err := os.UserHomeDir(); err == nil {
		dirs = append([]string{filepath.Join(configHome(home), "ghostty", "themes")}, dirs...)
	}
	for _, dir := range dirs {
		path := filepath.Join(dir, name)
		if _, err := os.Stat(path); err == nil {
			return path, true
		} else if !errors.Is(err, os.ErrNotExist) {
			return "", false
		}
	}
	return "", false
}

func setFontFamily(r *TerminalImport, value string) bool {
	value = strings.Trim(value, `"`)
	if value == "auto" || value == "monospace" || strings.Contains(value, "=") || !validFontFamily(value) {
		return false
	}
	r.FontFamily = &value
	return true
}

func setNumber(target **float64, value string, low, high float64) bool {
	number, err := strconv.ParseFloat(value, 64)
	if err != nil || !within(number, low, high) {
		return false
	}
	*target = &number
	return true
}

// kitty states the whole height in percent, ghostty only the diff
func setLineHeight(r *TerminalImport, value string, base float64) bool {
	percent, ok := strings.CutSuffix(strings.TrimSpace(value), "%")
	number, err := strconv.ParseFloat(percent, 64)
	height := base + number/100
	if !ok || err != nil || !within(height, minLineHeight, maxLineHeight) {
		return false
	}
	r.LineHeight = &height
	return true
}

func setCursorStyle(r *TerminalImport, value string) bool {
	var style CursorStyle
	switch value {
	case "block":
		style = CursorBlock
	case "beam", "bar":
		style = CursorBar
	case "underline":
		style = CursorUnderline
	default:
		return false
	}
	r.CursorStyle = &style
	return true
}

func setBool(target **bool, value string) bool {
	var enabled bool
	switch value {
	case "yes", "true", "clipboard", "both", "left", "right":
		enabled = true
	case "no", "false", "none":
	default:
		return false
	}
	*target = &enabled
	return true
}

func appDefaultTheme(app TerminalApp) TerminalTheme {
	if app == Ghostty {
		return TerminalTheme{
			Background:          "#282c34",
			Foreground:          "#ffffff",
			SelectionBackground: "#3e4451",
			ANSI: [16]string{
				"#1d1f21", "#cc6666", "#b5bd68", "#f0c674", "#81a2be", "#b294bb", "#8abeb7", "#c5c8c6",
				"#666666", "#d54e53", "#b9ca4a", "#e7c547", "#7aa6da", "#c397d8", "#70c0b1", "#eaeaea",
			},
		}
	}
	return TerminalTheme{
		Background:          "#000000",
		Foreground:          "#dddddd",
		SelectionBackground: "#44475a",
		ANSI: [16]string{
			"#000000", "#cc0403", "#19cb00", "#cecb00", "#0d73cc", "#cb1ed1", "#0dcdcd", "#dddddd",
			"#767676", "#f2201f", "#23fd00", "#fffd00", "#1a8fff", "#fd28ff", "#14ffff", "#ffffff",
		},
	}
}
