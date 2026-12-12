package sshconn

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"golang.org/x/crypto/ssh"
	"golang.org/x/crypto/ssh/knownhosts"
)

const (
	EventConnectionLost = "ssh:connection:lost"

	dialTimeout = 15 * time.Second

	keepAliveInterval  = 10 * time.Second
	keepAliveMaxSilent = 3
)

type ConnectionLost struct {
	ConnectionID string `json:"connectionId"`
}

func init() {
	application.RegisterEvent[ConnectionLost](EventConnectionLost)
}

type Clients struct {
	knownHostsPath string

	mu      sync.Mutex
	clients map[string]*ssh.Client
}

func NewClients(knownHostsPath string) *Clients {
	return &Clients{knownHostsPath: knownHostsPath, clients: make(map[string]*ssh.Client)}
}

func (c *Clients) dial(ctx context.Context, id, host string, port int, user string, auth []ssh.AuthMethod) (*ssh.Client, error) {
	hostKeyCallback, err := c.hostKeyCallback()
	if err != nil {
		return nil, fmt.Errorf("%w: verify host key: %w", ErrConnectFailed, err)
	}

	address := net.JoinHostPort(host, strconv.Itoa(port))
	dialer := net.Dialer{Timeout: dialTimeout}
	tcp, err := dialer.DialContext(ctx, "tcp", address)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrConnectFailed, err)
	}
	conn := &monitoredConn{Conn: tcp}
	// a server that accepts but never answers would block the handshake forever
	if err := conn.SetDeadline(time.Now().Add(dialTimeout)); err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("%w: %w", ErrConnectFailed, err)
	}
	sshConn, channels, requests, err := ssh.NewClientConn(conn, address, &ssh.ClientConfig{
		User:            user,
		Auth:            auth,
		HostKeyCallback: hostKeyCallback,
	})
	if err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("%w: %w", ErrConnectFailed, err)
	}
	client := ssh.NewClient(sshConn, channels, requests)

	session, err := client.NewSession()
	if err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("%w: open session: %w", ErrConnectFailed, err)
	}
	_ = session.Close()
	if err := conn.SetDeadline(time.Time{}); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("%w: %w", ErrConnectFailed, err)
	}

	c.mu.Lock()
	previous := c.clients[id]
	c.clients[id] = client
	c.mu.Unlock()

	if previous != nil {
		_ = previous.Close()
	}
	go c.watch(id, client, conn)
	return client, nil
}

// clients closed on purpose are already gone from the map and stay silent
func (c *Clients) watch(id string, client *ssh.Client, conn *monitoredConn) {
	done := make(chan struct{})
	go keepAlive(client, conn, done)
	_ = client.Wait()
	close(done)

	c.mu.Lock()
	lost := c.clients[id] == client
	if lost {
		delete(c.clients, id)
	}
	c.mu.Unlock()

	if lost {
		emit(EventConnectionLost, ConnectionLost{ConnectionID: id})
	}
}

func keepAlive(client *ssh.Client, conn *monitoredConn, done <-chan struct{}) {
	ticker := time.NewTicker(keepAliveInterval)
	defer ticker.Stop()

	silent := 0
	for {
		select {
		case <-done:
			return
		case <-ticker.C:
		}
		if conn.received.Swap(false) {
			silent = 0
			continue
		}
		if silent == keepAliveMaxSilent {
			_ = client.Close()
			return
		}
		silent++
		// any answer counts, even a refusal; it can block on a dead conn
		go func() { _, _, _ = client.SendRequest("keepalive@openssh.com", true, nil) }()
	}
}

type monitoredConn struct {
	net.Conn
	received atomic.Bool
}

func (c *monitoredConn) Read(b []byte) (int, error) {
	n, err := c.Conn.Read(b)
	if n > 0 {
		c.received.Store(true)
	}
	return n, err
}

func (c *Clients) get(id string) (*ssh.Client, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if client, ok := c.clients[id]; ok {
		return client, nil
	}
	return nil, ErrNotConnected
}

func (c *Clients) connected(id string) bool {
	_, err := c.get(id)
	return err == nil
}

func (c *Clients) close(id string) {
	c.mu.Lock()
	client := c.clients[id]
	delete(c.clients, id)
	c.mu.Unlock()

	if client != nil {
		_ = client.Close()
	}
}

func (c *Clients) closeAll() {
	c.mu.Lock()
	clients := c.clients
	c.clients = make(map[string]*ssh.Client)
	c.mu.Unlock()

	for _, client := range clients {
		_ = client.Close()
	}
}

func (c *Clients) hostKeyCallback() (ssh.HostKeyCallback, error) {
	file, err := os.OpenFile(c.knownHostsPath, os.O_CREATE|os.O_RDONLY, 0o600)
	if err != nil {
		return nil, err
	}
	_ = file.Close()

	known, err := knownhosts.New(c.knownHostsPath)
	if err != nil {
		return nil, err
	}

	return func(hostname string, remote net.Addr, key ssh.PublicKey) error {
		err := known(hostname, remote, key)
		var keyErr *knownhosts.KeyError
		if errors.As(err, &keyErr) && len(keyErr.Want) == 0 {
			return c.trustHost(hostname, remote, key)
		}
		return err
	}, nil
}

func (c *Clients) trustHost(hostname string, remote net.Addr, key ssh.PublicKey) (err error) {
	file, err := os.OpenFile(c.knownHostsPath, os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return fmt.Errorf("open known_hosts: %w", err)
	}
	defer func() { err = errors.Join(err, file.Close()) }()

	addresses := []string{knownhosts.Normalize(hostname)}
	if addr := knownhosts.Normalize(remote.String()); addr != addresses[0] {
		addresses = append(addresses, addr)
	}
	if _, err := file.WriteString(knownhosts.Line(addresses, key) + "\n"); err != nil {
		return fmt.Errorf("write known_hosts: %w", err)
	}
	return nil
}
