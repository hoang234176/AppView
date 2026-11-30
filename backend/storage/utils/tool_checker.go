package utils

import (
	"context"
	"fmt"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"
)

// ToolSpec mô tả đặc tả cấu hình của một công cụ dòng lệnh hệ thống.
type ToolSpec struct {
	Name          string
	CandidateCmds []string
	VersionArgs   []string
	VersionPrefix string
	InstallGuides map[string]string
	DefaultGuide  string
}

// GetInstallGuide trả về câu lệnh cài đặt nhanh tương ứng với hệ điều hành hiện tại.
func (s ToolSpec) GetInstallGuide(goos string) string {
	if guide, ok := s.InstallGuides[goos]; ok && guide != "" {
		return guide
	}
	if s.DefaultGuide != "" {
		return s.DefaultGuide
	}
	return fmt.Sprintf("Please install %s for your operating system", s.Name)
}

// GetCandidates trả về danh sách ứng viên lệnh theo hệ điều hành.
func (s ToolSpec) GetCandidates(goos string) []string {
	if goos == "windows" {
		candidates := make([]string, 0, len(s.CandidateCmds)*2)
		for _, cmd := range s.CandidateCmds {
			candidates = append(candidates, cmd)
			if !strings.HasSuffix(strings.ToLower(cmd), ".exe") {
				candidates = append(candidates, cmd+".exe")
			}
		}
		return candidates
	}
	return s.CandidateCmds
}

// ToolFFmpeg là đặc tả cho công cụ xử lý video/audio FFmpeg.
var ToolFFmpeg = ToolSpec{
	Name:          "FFmpeg",
	CandidateCmds: []string{"ffmpeg"},
	VersionArgs:   []string{"-version"},
	VersionPrefix: "ffmpeg version",
	InstallGuides: map[string]string{
		"darwin":  "brew install ffmpeg",
		"linux":   "sudo apt update && sudo apt install -y ffmpeg",
		"windows": "winget install Gyan.FFmpeg",
	},
	DefaultGuide: "Please install FFmpeg from https://ffmpeg.org",
}

// Tool7Zip là đặc tả cho công cụ nén và giải nén đa định dạng 7-Zip.
var Tool7Zip = ToolSpec{
	Name:          "7-Zip",
	CandidateCmds: []string{"7zz", "7z"},
	VersionArgs:   []string{"i"},
	VersionPrefix: "7-Zip",
	InstallGuides: map[string]string{
		"darwin":  "brew install sevenzip",
		"linux":   "sudo apt update && sudo apt install -y p7zip-full",
		"windows": "winget install 7zip.7zip",
	},
	DefaultGuide: "Please install 7-Zip from https://7-zip.org",
}

var (
	toolCache   = make(map[string]string)
	toolCacheMu sync.RWMutex
)

// GetCachedTool lấy lệnh đã được xác thực từ bộ nhớ đệm an toàn.
func GetCachedTool(toolName string) string {
	toolCacheMu.RLock()
	defer toolCacheMu.RUnlock()
	return toolCache[toolName]
}

// SetCachedTool lưu lệnh đã được xác thực vào bộ nhớ đệm an toàn.
func SetCachedTool(toolName, cmdName string) {
	toolCacheMu.Lock()
	defer toolCacheMu.Unlock()
	toolCache[toolName] = cmdName
}

// ClearToolCache xóa toàn bộ cache công cụ (chủ yếu phục vụ unit test).
func ClearToolCache() {
	toolCacheMu.Lock()
	defer toolCacheMu.Unlock()
	toolCache = make(map[string]string)
}

// ExtractBannerLine bóc tách dòng phiên bản đầu tiên có tiền tố tương ứng.
func ExtractBannerLine(output, prefix string) string {
	lines := strings.Split(output, "\n")
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, prefix) {
			return trimmed
		}
	}
	return ""
}

// TestSingleToolCommand thực thi lệnh lấy phiên bản thực tế của một công cụ cụ thể.
func TestSingleToolCommand(ctx context.Context, cmdName string, args []string, prefix string) (string, error) {
	cmd := exec.CommandContext(ctx, cmdName, args...)
	outputBytes, err := cmd.CombinedOutput()
	if err != nil {
		return "", err
	}

	banner := ExtractBannerLine(string(outputBytes), prefix)
	if banner == "" {
		return "", fmt.Errorf("unexpected output from %s: missing signature %q", cmdName, prefix)
	}

	return banner, nil
}

// VerifyTool kiểm tra và thực thi phiên bản thực tế của công cụ theo đặc tả ToolSpec.
// Trả về tên lệnh, chuỗi banner phiên bản hoặc error kèm câu lệnh cài đặt nhanh theo OS.
func VerifyTool(ctx context.Context, spec ToolSpec) (string, string, error) {
	if ctx == nil {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
	}

	candidates := spec.GetCandidates(runtime.GOOS)
	for _, cmdName := range candidates {
		if banner, err := TestSingleToolCommand(ctx, cmdName, spec.VersionArgs, spec.VersionPrefix); err == nil {
			return cmdName, banner, nil
		}
	}

	guideCmd := spec.GetInstallGuide(runtime.GOOS)
	return "", "", fmt.Errorf("%s is not installed or not working. Please install it using: %s", spec.Name, guideCmd)
}

// EnsureTool trả về ngay lệnh từ cache nếu có; nếu chưa có thì kiểm tra và lưu cache.
func EnsureTool(ctx context.Context, spec ToolSpec) (string, error) {
	if cached := GetCachedTool(spec.Name); cached != "" {
		return cached, nil
	}

	cmdName, _, err := VerifyTool(ctx, spec)
	if err != nil {
		return "", err
	}

	SetCachedTool(spec.Name, cmdName)
	return cmdName, nil
}

// InitToolStartup được gọi khi khởi động backend để kiểm tra và nạp cache công cụ.
func InitToolStartup(ctx context.Context, spec ToolSpec) (string, string, error) {
	cmdName, banner, err := VerifyTool(ctx, spec)
	if err != nil {
		return "", "", err
	}

	SetCachedTool(spec.Name, cmdName)
	return cmdName, banner, nil
}
