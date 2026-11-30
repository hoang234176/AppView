package downloader

import (
	"archive/zip"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestExtractVersionBanner(t *testing.T) {
	sampleOutput := `
7-Zip (z) 26.06 (x64) : Copyright (c) 1999-2026 Igor Pavlov : 2026-11-06
 64-bit locale=UTF-8 Threads:8 OPEN_MAX:4096

Formats:
 0 000000000 7z 7z
`
	banner := ExtractVersionBanner(sampleOutput)
	if !strings.Contains(banner, "7-Zip (z) 26.06") {
		t.Fatalf("kỳ vọng banner chứa '7-Zip (z) 26.06', thực tế nhận: %q", banner)
	}

	emptyBanner := ExtractVersionBanner("Random text without signature")
	if emptyBanner != "" {
		t.Fatalf("kỳ vọng chuỗi rỗng khi không có signature, thực tế nhận: %q", emptyBanner)
	}
}

func TestGetInstallGuide(t *testing.T) {
	tests := []struct {
		goos     string
		expected string
	}{
		{"darwin", "brew install sevenzip"},
		{"linux", "sudo apt update && sudo apt install -y p7zip-full"},
		{"windows", "winget install 7zip.7zip"},
		{"unknown", "Please install 7-Zip from https://7-zip.org"},
	}

	for _, tt := range tests {
		got := GetInstallGuide(tt.goos)
		if got != tt.expected {
			t.Errorf("GetInstallGuide(%q) = %q, kỳ vọng %q", tt.goos, got, tt.expected)
		}
	}
}

func TestVerify7zLibrary(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	cmdName, banner, err := Verify7zLibrary(ctx)
	if err != nil {
		t.Logf("Lưu ý: môi trường hiện tại không có 7z/7zz: %v", err)
		return
	}

	if cmdName != "7zz" && cmdName != "7z" && cmdName != "7z.exe" {
		t.Errorf("cmdName không hợp lệ: %q", cmdName)
	}
	if !strings.Contains(banner, "7-Zip") {
		t.Errorf("banner không chứa 7-Zip: %q", banner)
	}
	t.Logf("Xác thực 7-Zip thành công: lệnh=%s, version=%s", cmdName, banner)
}

func TestTest7zCommand_Invalid(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	_, err := Test7zCommand(ctx, "invalid_non_existent_7z_binary_123")
	if err == nil {
		t.Fatal("kỳ vọng lỗi khi chạy lệnh không tồn tại, nhưng nhận nil")
	}
}

func TestStripArchiveExtension(t *testing.T) {
	cases := []struct {
		input    string
		expected string
	}{
		{"bundle.zip", "bundle"},
		{"archive.tar.gz", "archive"},
		{"data.rar", "data"},
		{"backup.7z", "backup"},
		{"normal_video.mp4", "normal_video.mp4"},
	}

	for _, c := range cases {
		got := StripArchiveExtension(c.input)
		if got != c.expected {
			t.Errorf("StripArchiveExtension(%q) = %q, kỳ vọng %q", c.input, got, c.expected)
		}
	}
}

func TestResolveExtractTargetDir(t *testing.T) {
	p := filepath.Join("tmp", "downloads", "job1", "data.zip")
	target := ResolveExtractTargetDir(p)
	expected := filepath.Join("tmp", "downloads", "job1", "data")
	if target != expected {
		t.Errorf("ResolveExtractTargetDir(%q) = %q, kỳ vọng %q", p, target, expected)
	}
}

func TestClassifyExtractionError(t *testing.T) {
	// 1. Password required (hasPassword = false)
	err1 := ClassifyExtractionError([]byte("ERROR: can not open encrypted archive. Wrong password?"), false)
	if err1.Code != "PASSWORD_REQUIRED" {
		t.Errorf("Kỳ vọng PASSWORD_REQUIRED, nhận: %s", err1.Code)
	}

	// 2. Wrong password (hasPassword = true)
	err2 := ClassifyExtractionError([]byte("ERROR: Wrong password : file.txt"), true)
	if err2.Code != "WRONG_PASSWORD" {
		t.Errorf("Kỳ vọng WRONG_PASSWORD, nhận: %s", err2.Code)
	}

	// 3. Corrupted / other error
	err3 := ClassifyExtractionError([]byte("Data error in CRC checksum"), false)
	if err3.Code != "EXTRACTION_FAILED" {
		t.Errorf("Kỳ vọng EXTRACTION_FAILED, nhận: %s", err3.Code)
	}
}

func TestExtractArchive_RealZip(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	tempDir, err := os.MkdirTemp("", "extract_test_*")
	if err != nil {
		t.Fatalf("Không thể tạo temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	zipPath := filepath.Join(tempDir, "sample.zip")
	zipFile, err := os.Create(zipPath)
	if err != nil {
		t.Fatalf("Không thể tạo zip file: %v", err)
	}

	w := zip.NewWriter(zipFile)
	f, err := w.Create("hello.txt")
	if err != nil {
		t.Fatalf("Không thể tạo entry trong zip: %v", err)
	}
	_, _ = f.Write([]byte("Hello from AppView 7-Zip test"))
	_ = w.Close()
	_ = zipFile.Close()

	res, err := ExtractArchive(ctx, ExtractOptions{
		ArchivePath: zipPath,
	})
	if err != nil {
		t.Fatalf("ExtractArchive lỗi: %v", err)
	}

	// 1. Kiểm tra file nén gốc đã bị xóa chưa
	if _, statErr := os.Stat(zipPath); !os.IsNotExist(statErr) {
		t.Errorf("Kỳ vọng file nén gốc đã bị xóa, nhưng vẫn tồn tại: %s", zipPath)
	}

	// 2. Kiểm tra file giải nén ra
	extractedFile := filepath.Join(res.ExtractedDir, "hello.txt")
	content, err := os.ReadFile(extractedFile)
	if err != nil {
		t.Fatalf("Không đọc được file đã giải nén: %v", err)
	}
	if string(content) != "Hello from AppView 7-Zip test" {
		t.Errorf("Nội dung giải nén sai: %q", string(content))
	}
}

func TestCached7zBinary(t *testing.T) {
	old := GetCached7zBinary()
	defer SetCached7zBinary(old)

	SetCached7zBinary("test-7z-custom")
	if GetCached7zBinary() != "test-7z-custom" {
		t.Fatalf("kỳ vọng 'test-7z-custom', nhận: %q", GetCached7zBinary())
	}

	cmd, err := Ensure7zBinary(context.Background())
	if err != nil {
		t.Fatalf("Ensure7zBinary lỗi: %v", err)
	}
	if cmd != "test-7z-custom" {
		t.Fatalf("kỳ vọng lấy từ cache 'test-7z-custom', nhận: %q", cmd)
	}
}

func TestInit7zStartupCheck(t *testing.T) {
	cmd, banner, err := Init7zStartupCheck(context.Background())
	if err != nil {
		t.Logf("Môi trường không có 7z: %v", err)
		return
	}
	if cmd == "" || banner == "" {
		t.Errorf("Kỳ vọng cmd và banner không rỗng, nhận: cmd=%q, banner=%q", cmd, banner)
	}
	if GetCached7zBinary() != cmd {
		t.Errorf("Kỳ vọng binary được nạp vào cache sau startup check, nhận: %q", GetCached7zBinary())
	}
}
