package sshconn

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/Velarvo/velarvo-desktop/internal/files"
	"github.com/pkg/sftp"
	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/crypto/ssh"
)

const (
	EventTransferProgress = "sftp:transfer:progress"

	progressInterval = 120 * time.Millisecond

	// enough for the clients default of 64 parallel reads of 32 KiB
	remoteReadBuffer = 2 << 20

	maxNameAttempts = 1000
)

type TransferProgress struct {
	TransferID string `json:"transferId"`
	Done       int64  `json:"done"`
	Total      int64  `json:"total"`
}

func init() {
	application.RegisterEvent[TransferProgress](EventTransferProgress)
}

type sftpClient struct {
	ssh  *ssh.Client
	sftp *sftp.Client
}

type SFTP struct {
	clients *Clients

	mu     sync.Mutex
	opened map[string]sftpClient
}

type Conflict string

const (
	ConflictAsk      Conflict = "ask"
	ConflictReplace  Conflict = "replace"
	ConflictKeepBoth Conflict = "keepBoth"
)

func NewSFTP(clients *Clients) *SFTP {
	return &SFTP{clients: clients, opened: make(map[string]sftpClient)}
}

func (s *SFTP) client(connectionID string) (*sftp.Client, error) {
	sshClient, err := s.clients.get(connectionID)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if c, ok := s.opened[connectionID]; ok {
		if c.ssh == sshClient {
			return c.sftp, nil
		}
		_ = c.sftp.Close()
	}

	client, err := sftp.NewClient(sshClient)
	if err != nil {
		return nil, fmt.Errorf("open sftp: %w", err)
	}
	s.opened[connectionID] = sftpClient{ssh: sshClient, sftp: client}
	go s.watch(connectionID, client)
	return client, nil
}

// the server can end the sftp session while the ssh conn stays alive
func (s *SFTP) watch(connectionID string, client *sftp.Client) {
	_ = client.Wait()

	s.mu.Lock()
	defer s.mu.Unlock()
	if s.opened[connectionID].sftp == client {
		delete(s.opened, connectionID)
	}
}

func asConnectionLost(err error) error {
	if errors.Is(err, sftp.ErrSSHFxConnectionLost) {
		return fmt.Errorf("%w: %w", ErrConnectionLost, err)
	}
	return err
}

func (s *SFTP) Home(connectionID string) (_ string, err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return "", err
	}
	wd, err := client.Getwd()
	if errors.Is(err, sftp.ErrSSHFxConnectionLost) {
		return "", err
	}
	if err != nil || wd == "" {
		return "/", nil
	}
	return wd, nil
}

func (s *SFTP) List(connectionID, dir string) (_ []files.Entry, err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return nil, err
	}

	infos, err := client.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", dir, err)
	}

	entries := make([]files.Entry, 0, len(infos))
	for _, info := range infos {
		entry := files.Entry{
			Name:     info.Name(),
			Path:     path.Join(dir, info.Name()),
			Type:     files.TypeFile,
			Size:     info.Size(),
			Modified: info.ModTime().UnixMilli(),
		}
		isDir := info.IsDir()
		if info.Mode()&os.ModeSymlink != 0 {
			if target, err := client.Stat(entry.Path); err == nil {
				isDir = target.IsDir()
			}
		}
		if isDir {
			entry.Type, entry.Size = files.TypeDirectory, 0
		}
		entries = append(entries, entry)
	}
	files.SortEntries(entries)
	return entries, nil
}

func (s *SFTP) Mkdir(connectionID, dir string) (err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return err
	}
	if _, err := client.Lstat(dir); err == nil {
		return files.ErrTargetExists
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return client.Mkdir(dir)
}

func (s *SFTP) CreateFile(connectionID, target string) (err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return err
	}
	if _, err := client.Lstat(target); err == nil {
		return files.ErrTargetExists
	} else if !errors.Is(err, os.ErrNotExist) {
		return err
	}
	file, err := client.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL)
	if err != nil {
		return err
	}
	return file.Close()
}

func (s *SFTP) Remove(connectionID, target string) (err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return err
	}
	return client.RemoveAll(target)
}

func (s *SFTP) Rename(connectionID, from, to string) (err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return err
	}
	return client.Rename(from, to)
}

func (s *SFTP) Copy(ctx context.Context, connectionID, from, to string) (err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return err
	}
	src, info, err := openFile(client, from)
	if err != nil {
		return err
	}
	defer func() { _ = src.Close() }()

	dst, err := client.Create(to)
	if err != nil {
		return err
	}
	defer func() { _ = dst.Close() }()

	if err := copyToRemote(ctx, dst, bufio.NewReaderSize(src, remoteReadBuffer), "", info.Size()); err != nil {
		_ = client.Remove(to)
		return err
	}
	_ = client.Chmod(to, info.Mode().Perm())
	return nil
}

func (s *SFTP) Preview(connectionID, remotePath string) (_ files.Preview, err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return files.Preview{}, err
	}
	file, info, err := openFile(client, remotePath)
	if err != nil {
		return files.Preview{}, err
	}
	defer func() { _ = file.Close() }()

	return files.BuildPreview(path.Base(remotePath), remotePath, info.Size(), file)
}

func (s *SFTP) Download(ctx context.Context, connectionID, remotePath, localPath, transferID string, conflict Conflict) (_ string, err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return "", err
	}

	localPath = filepath.Clean(localPath)
	exists, err := localExists(localPath)
	if err != nil {
		return "", err
	}
	if conflict == ConflictAsk && exists {
		return "", files.ErrTargetExists
	}

	src, info, err := openFile(client, remotePath)
	if err != nil {
		return "", err
	}
	defer func() { _ = src.Close() }()

	target := localPath

	if conflict == ConflictKeepBoth && exists {
		target, err = freeLocalPath(localPath)
		if err != nil {
			return "", err
		}
	}

	if err := os.MkdirAll(filepath.Dir(target), 0o750); err != nil {
		return "", err
	}
	dst, err := os.Create(filepath.Clean(target))
	if err != nil {
		return "", err
	}
	defer func() { _ = dst.Close() }()

	if err := copyToLocal(ctx, dst, src, transferID, info.Size()); err != nil {
		_ = dst.Close()
		_ = os.Remove(target)
		return "", err
	}
	if err := dst.Sync(); err != nil {
		return "", err
	}
	return target, nil
}

func (s *SFTP) Upload(ctx context.Context, connectionID, localPath, remotePath, transferID string, conflict Conflict) (_ string, err error) {
	defer func() { err = asConnectionLost(err) }()

	client, err := s.client(connectionID)
	if err != nil {
		return "", err
	}

	exists, err := remoteExists(client, remotePath)
	if conflict == ConflictAsk {
		if err != nil {
			return "", err
		}
		if exists {
			return "", files.ErrTargetExists
		}
	}

	localPath = filepath.Clean(localPath)
	info, err := os.Stat(localPath)
	if err != nil {
		return "", err
	}
	if !info.Mode().IsRegular() {
		return "", files.ErrNotAFile
	}
	src, err := os.Open(localPath)
	if err != nil {
		return "", err
	}
	defer func() { _ = src.Close() }()

	target := remotePath

	if conflict == ConflictKeepBoth && exists {
		target, err = freeRemotePath(client, remotePath)

		if err != nil {
			return "", err
		}
	}

	if parent := path.Dir(target); parent != "." && parent != "/" {
		_ = client.MkdirAll(parent)
	}
	dst, err := client.Create(target)
	if err != nil {
		return "", err
	}
	defer func() { _ = dst.Close() }()

	if err := copyToRemote(ctx, dst, src, transferID, info.Size()); err != nil {
		_ = dst.Close()
		_ = client.Remove(target)
		return "", err
	}
	_ = client.Chmod(target, info.Mode().Perm())
	return target, nil
}

func openFile(client *sftp.Client, remotePath string) (*sftp.File, os.FileInfo, error) {
	info, err := client.Stat(remotePath)
	if err != nil {
		return nil, nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, nil, files.ErrNotAFile
	}
	file, err := client.Open(remotePath)
	if err != nil {
		return nil, nil, err
	}
	return file, info, nil
}

func copyToLocal(ctx context.Context, dst io.Writer, src *sftp.File, transferID string, total int64) error {
	p := &progress{ctx: ctx, id: transferID, total: total}
	if _, err := io.Copy(&progressWriter{progress: p, w: dst}, src); err != nil {
		return err
	}
	p.report()
	return nil
}

func copyToRemote(ctx context.Context, dst *sftp.File, src io.Reader, transferID string, total int64) error {
	p := &progress{ctx: ctx, id: transferID, total: total}
	if _, err := dst.ReadFromWithConcurrency(&progressReader{progress: p, r: src}, 0); err != nil {
		return err
	}
	p.report()
	return nil
}

func remoteExists(client *sftp.Client, target string) (bool, error) {
	_, err := client.Lstat(target)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	return err == nil, err
}

func freeRemotePath(client *sftp.Client, target string) (string, error) {
	dir, fileName := path.Split(target)
	return freePath(fileName, func(name string) (string, bool, error) {
		candid := path.Join(dir, name)
		exists, err := remoteExists(client, candid)
		return candid, exists, err
	})
}

func localExists(target string) (bool, error) {
	_, err := os.Lstat(target)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	return err == nil, err
}

func freeLocalPath(target string) (string, error) {
	dir, fileName := filepath.Split(target)
	return freePath(fileName, func(name string) (string, bool, error) {
		candid := filepath.Join(dir, name)
		exists, err := localExists(candid)
		return candid, exists, err
	})
}

func freePath(fileName string, check func(name string) (string, bool, error)) (string, error) {
	ext := path.Ext(fileName)
	if fileName == ext {
		ext = ""
	}
	stem := strings.TrimSuffix(fileName, ext)

	for i := 1; i <= maxNameAttempts; i++ {
		candid, exists, err := check(fmt.Sprintf("%s (%d)%s", stem, i, ext))
		if err != nil {
			return "", err
		}
		if !exists {
			return candid, nil
		}
	}
	return "", files.ErrTargetExists
}

type progress struct {
	ctx      context.Context
	id       string
	done     int64
	total    int64
	reported time.Time
}

func (p *progress) add(n int) {
	p.done += int64(n)
	if time.Since(p.reported) >= progressInterval {
		p.report()
	}
}

func (p *progress) report() {
	p.reported = time.Now()
	if p.id != "" {
		emit(EventTransferProgress, TransferProgress{TransferID: p.id, Done: p.done, Total: p.total})
	}
}

type progressWriter struct {
	*progress
	w io.Writer
}

func (p *progressWriter) Write(b []byte) (int, error) {
	if err := p.ctx.Err(); err != nil {
		return 0, err
	}
	n, err := p.w.Write(b)
	p.add(n)
	return n, err
}

type progressReader struct {
	*progress
	r io.Reader
}

func (p *progressReader) Read(b []byte) (int, error) {
	if err := p.ctx.Err(); err != nil {
		return 0, err
	}
	n, err := p.r.Read(b)
	p.add(n)
	return n, err
}
