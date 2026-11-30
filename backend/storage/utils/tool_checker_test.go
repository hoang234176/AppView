package utils

import (
	"context"
	"strings"
	"testing"
	"time"
)

func TestToolSpec_GetInstallGuide(t *testing.T) {
	guideDarwin := ToolFFmpeg.GetInstallGuide("darwin")
	if guideDarwin != "brew install ffmpeg" {
		t.Errorf("GetInstallGuide(darwin) = %q, kỳ vọng 'brew install ffmpeg'", guideDarwin)
	}

	guideLinux := Tool7Zip.GetInstallGuide("linux")
	if guideLinux != "sudo apt update && sudo apt install -y p7zip-full" {
		t.Errorf("GetInstallGuide(linux) = %q", guideLinux)
	}

	guideUnknown := Tool7Zip.GetInstallGuide("unknown_os")
	if !strings.Contains(guideUnknown, "Please install 7-Zip") {
		t.Errorf("GetInstallGuide(unknown) = %q", guideUnknown)
	}
}

func TestToolSpec_GetCandidates(t *testing.T) {
	candidatesUnix := Tool7Zip.GetCandidates("darwin")
	if len(candidatesUnix) != 2 || candidatesUnix[0] != "7zz" {
		t.Errorf("GetCandidates(darwin) sai: %v", candidatesUnix)
	}

	candidatesWin := Tool7Zip.GetCandidates("windows")
	if len(candidatesWin) < 4 {
		t.Errorf("GetCandidates(windows) kỳ vọng chứa cả .exe, thực tế: %v", candidatesWin)
	}
}

func TestExtractBannerLine(t *testing.T) {
	output := `
ffmpeg version 6.0 Copyright (c) 2000-2023 the FFmpeg developers
built with Apple clang
`
	line := ExtractBannerLine(output, "ffmpeg version")
	if !strings.Contains(line, "ffmpeg version 6.0") {
		t.Errorf("ExtractBannerLine sai: %q", line)
	}

	empty := ExtractBannerLine(output, "non_existent_prefix")
	if empty != "" {
		t.Errorf("Kỳ vọng chuỗi rỗng, nhận: %q", empty)
	}
}

func TestVerifyTool_RealTools(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// 1. Kiểm tra 7-Zip
	cmd7z, banner7z, err7z := VerifyTool(ctx, Tool7Zip)
	if err7z == nil {
		t.Logf("Xác thực 7-Zip thành công: %s (%s)", cmd7z, banner7z)
		if !strings.Contains(banner7z, "7-Zip") {
			t.Errorf("Banner 7-Zip không chứa signature: %q", banner7z)
		}
	} else {
		t.Logf("Môi trường không có 7-Zip: %v", err7z)
	}

	// 2. Kiểm tra FFmpeg
	cmdFfmpeg, bannerFfmpeg, errFfmpeg := VerifyTool(ctx, ToolFFmpeg)
	if errFfmpeg == nil {
		t.Logf("Xác thực FFmpeg thành công: %s (%s)", cmdFfmpeg, bannerFfmpeg)
		if !strings.Contains(bannerFfmpeg, "ffmpeg version") {
			t.Errorf("Banner FFmpeg không chứa signature: %q", bannerFfmpeg)
		}
	} else {
		t.Logf("Môi trường không có FFmpeg: %v", errFfmpeg)
	}
}

func TestEnsureTool_Cache(t *testing.T) {
	ClearToolCache()
	defer ClearToolCache()

	spec := ToolSpec{
		Name:          "MockTool",
		CandidateCmds: []string{"mock_cmd_123"},
		VersionArgs:   []string{"-v"},
		VersionPrefix: "mock",
	}

	// Khi chưa cache -> lỗi vì mock_cmd_123 không tồn tại
	_, err := EnsureTool(context.Background(), spec)
	if err == nil {
		t.Fatal("Kỳ vọng lỗi khi lệnh không tồn tại")
	}

	// Đặt vào cache
	SetCachedTool("MockTool", "mock_cached_cmd")
	cmd, err := EnsureTool(context.Background(), spec)
	if err != nil {
		t.Fatalf("EnsureTool lỗi: %v", err)
	}
	if cmd != "mock_cached_cmd" {
		t.Fatalf("Kỳ vọng lấy từ cache 'mock_cached_cmd', nhận: %q", cmd)
	}
}
