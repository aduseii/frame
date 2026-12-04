package main

import (
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

//go:embed all:app
var app embed.FS

func main() {
	root, err := fs.Sub(app, "app")
	if err != nil {
		fail(err)
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fail(err)
	}
	go func() {
		_ = http.Serve(ln, http.FileServer(http.FS(root)))
	}()

	url := fmt.Sprintf("http://127.0.0.1:%d/", ln.Addr().(*net.TCPAddr).Port)
	cmd := edge(url)
	if cmd == nil {
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
		time.Sleep(12 * time.Hour)
		return
	}
	_ = cmd.Run()
}

func edge(url string) *exec.Cmd {
	dir := filepath.Join(os.Getenv("LOCALAPPDATA"), "Frame")
	_ = os.MkdirAll(dir, 0o755)
	args := []string{
		"--app=" + url,
		"--user-data-dir=" + dir,
		"--no-first-run",
		"--disable-extensions",
		"--window-size=1280,860",
	}
	for _, path := range []string{
		filepath.Join(os.Getenv("PROGRAMFILES"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("PROGRAMFILES(X86)"), `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(os.Getenv("LOCALAPPDATA"), `Microsoft\Edge\Application\msedge.exe`),
	} {
		if path == "" {
			continue
		}
		if _, err := os.Stat(path); err == nil {
			return exec.Command(path, args...)
		}
	}
	return nil
}

func fail(err error) {
	msg := "Frame could not start: " + err.Error()
	_ = exec.Command("powershell", "-NoProfile", "-Command",
		"Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('"+msg+"','Frame')").Run()
	os.Exit(1)
}
