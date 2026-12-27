package main

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf16"

	"golang.org/x/sys/windows"
)

type request struct {
	Command string
	Work    string
	Network bool
	Tools   bool
	Heavy   bool
	Runtime struct {
		Roots, Bins          []string
		PythonPath, NodePath string
	}
}

type launch struct {
	exe, line, cwd string
	env, readonly  []string
	timeout        uint32
}

func prepare(req request) (launch, error) {
	system, err := windows.GetSystemDirectory()
	if err != nil {
		return launch{}, err
	}
	root, err := windows.GetWindowsDirectory()
	if err != nil {
		return launch{}, err
	}
	work := filepath.Clean(req.Work)
	if !filepath.IsAbs(work) || len(filepath.VolumeName(work)) != 2 || filepath.Dir(work) == work ||
		strings.ContainsAny(work, ";\x00") || len(req.Command) == 0 || len(utf16.Encode([]rune(req.Command))) > 4096 ||
		strings.ContainsAny(req.Command, "\r\x00") {
		return launch{}, errors.New("invalid workspace or command")
	}
	ps := filepath.Join(system, "WindowsPowerShell", "v1.0")
	exe := filepath.Join(ps, "powershell.exe")
	paths := []string{system, root, ps}
	readonly := []string{root}
	for _, dir := range req.Runtime.Roots {
		if !filepath.IsAbs(dir) || filepath.Dir(dir) == dir || strings.ContainsAny(dir, ";\x00") {
			return launch{}, errors.New("invalid runtime path")
		}
		readonly = append(readonly, dir)
	}
	paths = append(req.Runtime.Bins, paths...)
	if req.Tools {
		programs := os.Getenv("ProgramFiles")
		if filepath.IsAbs(programs) {
			python, _ := filepath.Glob(filepath.Join(programs, "Python3*"))
			for _, dir := range append(python, filepath.Join(programs, "nodejs"), filepath.Join(programs, "Git", "cmd")) {
				info, err := os.Lstat(dir)
				if err == nil && info.IsDir() && info.Mode()&os.ModeSymlink == 0 {
					paths = append(paths, dir)
					if filepath.Base(dir) == "cmd" {
						dir = filepath.Dir(dir)
					}
					readonly = append(readonly, dir)
				}
			}
		}
	}
	script := "$ErrorActionPreference = 'Stop'\n[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n$OutputEncoding = [Console]::OutputEncoding\n" + req.Command
	units := utf16.Encode([]rune(script))
	buf := make([]byte, 2*len(units))
	for i, unit := range units {
		binary.LittleEndian.PutUint16(buf[i*2:], unit)
	}
	line := windows.ComposeCommandLine([]string{exe, "-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", base64.StdEncoding.EncodeToString(buf)})
	env := []string{
		"APPDATA=" + work, "COMSPEC=" + filepath.Join(system, "cmd.exe"), "HOME=" + work,
		"GIT_CONFIG_NOSYSTEM=1", "LOCALAPPDATA=" + work, "PATH=" + strings.Join(paths, ";"), "PATHEXT=.COM;.EXE;.BAT;.CMD",
		"PSModulePath=" + filepath.Join(ps, "Modules"), "SystemRoot=" + root,
		"TEMP=" + work, "TMP=" + work, "USERPROFILE=" + work, "WINDIR=" + root,
	}
	if req.Runtime.PythonPath != "" {
		env = append(env, "PYTHONPATH="+req.Runtime.PythonPath)
	}
	if req.Runtime.NodePath != "" {
		env = append(env, "NODE_PATH="+req.Runtime.NodePath)
	}
	timeout := uint32(60000)
	if req.Heavy {
		timeout = 180000
	}
	return launch{exe, line, work, env, readonly, timeout}, nil
}

// 探测与执行共用同一配置，探测不会启动用户命令
func probeMXC(parent context.Context, req request, child launch) (launch, bool) {
	self, err := os.Executable()
	if err != nil {
		return launch{}, false
	}
	exe := filepath.Join(filepath.Dir(self), "mxc", "wxc-exec.exe")
	egress := "deny"
	if req.Network {
		egress = "allow"
	}
	config, err := json.Marshal(map[string]any{
		"version": "1.0.0", "containment": "processcontainer",
		"lifecycle":  map[string]bool{"destroyOnExit": true, "preservePolicy": false},
		"process":    map[string]any{"commandLine": child.line, "cwd": child.cwd, "env": child.env, "timeout": child.timeout},
		"filesystem": map[string][]string{"readwritePaths": {child.cwd}, "readonlyPaths": child.readonly},
		"network":    map[string]any{"egress": map[string]string{"default": egress}, "ingress": map[string]string{"default": "deny", "hostLoopback": "deny"}},
		"ui":         map[string]bool{"disable": true},
	})
	if err != nil {
		return launch{}, false
	}
	ctx, cancel := context.WithTimeout(parent, 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, exe, "--probe", "--config-env")
	cmd.Env = append(os.Environ(), "MXC_CONFIG_BASE64="+base64.StdEncoding.EncodeToString(config))
	cmd.Dir = filepath.Dir(exe)
	cmd.SysProcAttr = &windows.SysProcAttr{HideWindow: true}
	out, err := cmd.Output()
	var result struct{ Tier, Error string }
	if err != nil || json.Unmarshal(out, &result) != nil || result.Error != "" {
		return launch{}, false
	}
	switch result.Tier {
	case "base-container":
		return launch{exe, windows.ComposeCommandLine([]string{exe, "--config-env"}), cmd.Dir, cmd.Env, nil, child.timeout + 5000}, true
	}
	return launch{}, false
}
