//go:build windows

package configs

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	kernel32DLL        = syscall.NewLazyDLL("kernel32.dll")
	procGetDiskFreeExW = kernel32DLL.NewProc("GetDiskFreeSpaceExW")
)

// isPathMounted verifies that the target directory exists on Windows and is not a symlink.
func isPathMounted(path string) bool {
	cleanPath := filepath.Clean(path)
	fi, err := os.Lstat(cleanPath)
	if err != nil {
		return false
	}
	if fi.Mode()&os.ModeSymlink != 0 {
		return false
	}
	return fi.IsDir()
}

// ReadDiskUsage returns total, available, and used byte counts using GetDiskFreeSpaceExW on Windows.
func ReadDiskUsage(cleanPath string) (total, avail, used int64, ok bool) {
	return readDiskUsage(cleanPath)
}

// readDiskUsage returns total, available, and used byte counts using GetDiskFreeSpaceExW on Windows.
func readDiskUsage(cleanPath string) (total, avail, used int64, ok bool) {
	if !isPathMounted(cleanPath) {
		return 0, 0, 0, false
	}

	pathPtr, err := syscall.UTF16PtrFromString(cleanPath)
	if err != nil {
		return 0, 0, 0, false
	}

	var freeBytesAvailable uint64
	var totalNumberOfBytes uint64
	var totalNumberOfFreeBytes uint64

	r1, _, _ := procGetDiskFreeExW.Call(
		uintptr(unsafe.Pointer(pathPtr)),
		uintptr(unsafe.Pointer(&freeBytesAvailable)),
		uintptr(unsafe.Pointer(&totalNumberOfBytes)),
		uintptr(unsafe.Pointer(&totalNumberOfFreeBytes)),
	)
	if r1 == 0 || totalNumberOfBytes == 0 {
		return 0, 0, 0, false
	}

	total = int64(totalNumberOfBytes)
	avail = int64(freeBytesAvailable)
	used = int64(totalNumberOfBytes - totalNumberOfFreeBytes)
	return total, avail, used, true
}
