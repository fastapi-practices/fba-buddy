package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"sort"
	"strings"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	securityCapabilitiesAttribute = 0x00020009
	jobListAttribute              = 0x0002000d
	tokenIsAppContainer           = 29
	maxOutput                     = 16000
	fileDeleteChild               = 0x40
)

// 与 Windows SDK 的 SECURITY_CAPABILITIES 布局一致
type securityCapabilities struct {
	sid             *windows.SID
	capabilities    *windows.SIDAndAttributes
	count, reserved uint32
}

func main() {
	code, err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "Windows sandbox:", err)
		os.Exit(125)
	}
	os.Exit(int(code))
}

func run() (uint32, error) {
	var req request
	if err := json.NewDecoder(io.LimitReader(os.Stdin, 65536)).Decode(&req); err != nil {
		return 0, err
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		io.Copy(io.Discard, os.Stdin)
		cancel()
	}()
	child, err := prepare(req)
	if err != nil {
		return 0, err
	}
	if mxc, ok := probeMXC(ctx, req, child); ok {
		return runCommand(ctx, nil, mxc, req)
	}
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	userenv := windows.NewLazySystemDLL("userenv.dll")
	create := userenv.NewProc("CreateAppContainerProfile")
	remove := userenv.NewProc("DeleteAppContainerProfile")
	for _, proc := range []*windows.LazyProc{create, remove} {
		if err := proc.Find(); err != nil {
			return 0, err
		}
	}
	var id [16]byte
	rand.Read(id[:])
	name, _ := windows.UTF16PtrFromString("FbaBuddy.Sandbox." + hex.EncodeToString(id[:]))
	var sid *windows.SID
	hr, _, _ := create.Call(uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)),
		uintptr(unsafe.Pointer(name)), 0, 0, uintptr(unsafe.Pointer(&sid)))
	if hr != 0 {
		return 0, fmt.Errorf("CreateAppContainerProfile: 0x%x", hr)
	}
	defer windows.FreeSid(sid)
	defer func() {
		if hr, _, _ := remove.Call(uintptr(unsafe.Pointer(name))); hr != 0 {
			fmt.Fprintf(os.Stderr, "DeleteAppContainerProfile: 0x%x\n", hr)
		}
	}()

	return runInContainer(ctx, sid, child, req)
}

func runInContainer(ctx context.Context, sid *windows.SID, child launch, req request) (code uint32, err error) {
	for index, dir := range append([]string{child.cwd}, req.Runtime.Roots...) {
		cwd, err := windows.UTF16PtrFromString(dir)
		if err != nil {
			return 0, err
		}
		handle, err := windows.CreateFile(cwd, windows.READ_CONTROL|windows.WRITE_DAC|windows.FILE_READ_ATTRIBUTES,
			windows.FILE_SHARE_READ|windows.FILE_SHARE_WRITE, nil, windows.OPEN_EXISTING,
			windows.FILE_FLAG_BACKUP_SEMANTICS|windows.FILE_FLAG_OPEN_REPARSE_POINT, 0)
		// 只读安装目录可能已有容器读取权限，不能修改时保留其原有权限
		if index != 0 && errors.Is(err, windows.ERROR_ACCESS_DENIED) {
			continue
		}
		if err != nil {
			return 0, err
		}
		defer windows.CloseHandle(handle)
		var info windows.ByHandleFileInformation
		if err := windows.GetFileInformationByHandle(handle, &info); err != nil {
			return 0, err
		}
		if info.FileAttributes&windows.FILE_ATTRIBUTE_REPARSE_POINT != 0 {
			return 0, errors.New("invalid workspace link")
		}
		readonly := index != 0
		if err := directoryAccess(handle, sid, windows.GRANT_ACCESS, readonly); err != nil {
			return 0, err
		}
		defer func() {
			err = errors.Join(err, directoryAccess(handle, sid, windows.REVOKE_ACCESS, readonly))
		}()
	}
	return runCommand(ctx, sid, child, req)
}

// 每次只增删当前临时容器的权限，保留目录上其他主体的变更
func directoryAccess(handle windows.Handle, sid *windows.SID, mode windows.ACCESS_MODE, readonly bool) error {
	sd, err := windows.GetSecurityInfo(handle, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		return err
	}
	acl, _, err := sd.DACL()
	if err != nil {
		return err
	}
	if acl == nil {
		return errors.New("workspace requires an access control list")
	}
	permissions := windows.ACCESS_MASK(windows.FILE_GENERIC_READ | windows.FILE_GENERIC_EXECUTE)
	if !readonly {
		permissions |= windows.FILE_GENERIC_WRITE | fileDeleteChild
	}
	entry := windows.EXPLICIT_ACCESS{
		AccessPermissions: permissions,
		AccessMode:        mode, Inheritance: windows.SUB_CONTAINERS_AND_OBJECTS_INHERIT,
		Trustee: windows.TRUSTEE{TrusteeForm: windows.TRUSTEE_IS_SID, TrusteeValue: windows.TrusteeValueFromSID(sid)},
	}
	next, err := windows.ACLFromEntries([]windows.EXPLICIT_ACCESS{entry}, acl)
	if err != nil {
		return err
	}
	return windows.SetSecurityInfo(handle, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION, nil, nil, next, nil)
}

func runCommand(ctx context.Context, sid *windows.SID, child launch, req request) (uint32, error) {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return 0, err
	}
	defer windows.CloseHandle(job)
	var limits windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
		windows.JOB_OBJECT_LIMIT_ACTIVE_PROCESS | windows.JOB_OBJECT_LIMIT_JOB_MEMORY
	limits.BasicLimitInformation.ActiveProcessLimit = 32
	limits.JobMemoryLimit = 1 << 30
	if req.Heavy {
		limits.JobMemoryLimit = 2 << 30
	}
	if _, err := windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation,
		uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits))); err != nil {
		return 0, err
	}

	input, err := os.Open(os.DevNull)
	if err != nil {
		return 0, err
	}
	defer input.Close()
	reader, writer, err := os.Pipe()
	if err != nil {
		return 0, err
	}
	defer reader.Close()
	defer writer.Close()
	handles := [2]windows.Handle{windows.Handle(input.Fd()), windows.Handle(writer.Fd())}
	for _, h := range handles {
		if err := windows.SetHandleInformation(h, windows.HANDLE_FLAG_INHERIT, windows.HANDLE_FLAG_INHERIT); err != nil {
			return 0, err
		}
	}

	// 创建时同时绑定容器、进程组和标准流，不继承桌面进程的其他句柄
	attrs, err := windows.NewProcThreadAttributeList(3)
	if err != nil {
		return 0, err
	}
	defer attrs.Delete()
	if sid != nil {
		caps := securityCapabilities{sid: sid}
		if req.Network {
			internet, err := windows.StringToSid("S-1-15-3-1")
			if err != nil {
				return 0, err
			}
			caps.capabilities = &windows.SIDAndAttributes{Sid: internet, Attributes: windows.SE_GROUP_ENABLED}
			caps.count = 1
		}
		if err := attrs.Update(securityCapabilitiesAttribute, unsafe.Pointer(&caps), unsafe.Sizeof(caps)); err != nil {
			return 0, err
		}
	}
	if err := attrs.Update(jobListAttribute, unsafe.Pointer(&job), unsafe.Sizeof(job)); err != nil {
		return 0, err
	}
	if err := attrs.Update(windows.PROC_THREAD_ATTRIBUTE_HANDLE_LIST, unsafe.Pointer(&handles), unsafe.Sizeof(handles)); err != nil {
		return 0, err
	}
	app, err := windows.UTF16PtrFromString(child.exe)
	if err != nil {
		return 0, err
	}
	cwd, err := windows.UTF16PtrFromString(child.cwd)
	if err != nil {
		return 0, err
	}
	line, err := windows.UTF16FromString(child.line)
	if err != nil {
		return 0, err
	}
	sort.Slice(child.env, func(i, j int) bool { return strings.ToUpper(child.env[i]) < strings.ToUpper(child.env[j]) })
	env := utf16.Encode([]rune(strings.Join(child.env, "\x00") + "\x00\x00"))
	var startup windows.StartupInfoEx
	startup.Cb = uint32(unsafe.Sizeof(startup))
	startup.ProcThreadAttributeList = attrs.List()
	startup.Flags = windows.STARTF_USESTDHANDLES
	startup.StdInput, startup.StdOutput, startup.StdErr = handles[0], handles[1], handles[1]
	var pi windows.ProcessInformation
	flags := uint32(windows.CREATE_NO_WINDOW | windows.CREATE_UNICODE_ENVIRONMENT |
		windows.EXTENDED_STARTUPINFO_PRESENT | windows.CREATE_SUSPENDED)
	if err := windows.CreateProcess(app, &line[0], nil, nil, true, flags, &env[0], cwd, &startup.StartupInfo, &pi); err != nil {
		return 0, err
	}
	defer windows.CloseHandle(pi.Process)
	defer windows.CloseHandle(pi.Thread)
	writer.Close()

	if sid != nil {
		// 在执行首条指令前核对隔离令牌
		var token windows.Token
		if err := windows.OpenProcessToken(pi.Process, windows.TOKEN_QUERY, &token); err != nil {
			return 0, err
		}
		defer token.Close()
		var isolated, size uint32
		if err := windows.GetTokenInformation(token, tokenIsAppContainer, (*byte)(unsafe.Pointer(&isolated)), 4, &size); err != nil {
			return 0, err
		}
		if isolated != 1 {
			return 0, errors.New("missing AppContainer token")
		}
	}
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	if _, err := windows.ResumeThread(pi.Thread); err != nil {
		return 0, err
	}

	done := make(chan []byte, 1)
	go func() {
		buf, _ := io.ReadAll(io.LimitReader(reader, maxOutput+1))
		if len(buf) > maxOutput {
			windows.TerminateJobObject(job, 125)
		}
		done <- buf
	}()
	stopped := make(chan struct{})
	stop := context.AfterFunc(ctx, func() {
		windows.TerminateJobObject(job, 125)
		close(stopped)
	})
	state, err := windows.WaitForSingleObject(pi.Process, child.timeout)
	if !stop() {
		<-stopped
	}
	if err != nil {
		return 0, err
	}
	if state != windows.WAIT_OBJECT_0 {
		return 0, errors.New("timeout")
	}
	var code uint32
	if err := windows.GetExitCodeProcess(pi.Process, &code); err != nil {
		return 0, err
	}
	if err := windows.TerminateJobObject(job, 125); err != nil {
		return 0, err
	}
	buf := <-done
	if len(buf) > maxOutput {
		fmt.Println("output truncated")
	}
	os.Stdout.Write(buf)
	return code, nil
}
