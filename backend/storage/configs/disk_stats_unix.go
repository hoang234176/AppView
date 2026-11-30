//go:build !windows

package configs

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
)

// isPathMounted verifies whether path is a real mounted volume rather than an unmounted ghost folder on the host disk.
func isPathMounted(path string) bool {
	cleanPath := filepath.Clean(path)
	fi, err := os.Lstat(cleanPath)
	if err != nil {
		return false
	}
	if fi.Mode()&os.ModeSymlink != 0 {
		return false
	}

	parent := filepath.Dir(cleanPath)
	pfi, err := os.Lstat(parent)
	if err != nil {
		return false
	}

	stat, ok1 := fi.Sys().(*syscall.Stat_t)
	pstat, ok2 := pfi.Sys().(*syscall.Stat_t)
	if !ok1 || !ok2 {
		return false
	}

	// For macOS /Volumes/<Name> or Linux /media/<Name> /mnt/<Name>:
	// If the directory is under a system mount root, its device ID MUST differ from parent.
	parentClean := filepath.Clean(parent)
	if parentClean == "/Volumes" || strings.HasPrefix(parentClean, "/Volumes/") ||
		parentClean == "/media" || strings.HasPrefix(parentClean, "/media/") ||
		parentClean == "/mnt" || strings.HasPrefix(parentClean, "/mnt/") {
		return stat.Dev != pstat.Dev
	}

	return true
}

// ReadDiskUsage returns total, available, and used byte counts for a mounted Unix directory.
func ReadDiskUsage(cleanPath string) (total, avail, used int64, ok bool) {
	return readDiskUsage(cleanPath)
}

// readDiskUsage returns total, available, and used byte counts for a mounted Unix directory.
func readDiskUsage(cleanPath string) (total, avail, used int64, ok bool) {
	var stat syscall.Statfs_t
	if !isPathMounted(cleanPath) || syscall.Statfs(cleanPath, &stat) != nil || int64(stat.Blocks) <= 0 {
		return 0, 0, 0, false
	}
	block := int64(stat.Bsize)
	total = int64(stat.Blocks) * block
	avail = int64(stat.Bavail) * block
	used = total - int64(stat.Bfree)*block
	return total, avail, used, true
}
