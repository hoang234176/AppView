package utils

import (
	"path/filepath"
	"testing"

	"backend/configs"
)

func TestEnsureDownloadTarget(t *testing.T) {
	tempRoot := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempRoot)

	// 1. Kiểm tra File nén gốc (fallback khi driveID rỗng)
	expectedArchive := filepath.Join(tempRoot, "downloads", "archives")
	dir, created, err := EnsureDownloadTarget("", CategoryArchive)
	if err != nil {
		t.Fatalf("EnsureDownloadTarget(CategoryArchive) lỗi: %v", err)
	}
	if dir != expectedArchive || !created {
		t.Errorf("Tạo thư mục archives thất bại")
	}

	// 2. Kiểm tra File nén kèm nguồn mediafire (fallback khi driveID rỗng)
	expectedMediafire := filepath.Join(tempRoot, "downloads", "archives", "mediafire")
	dirMf, createdMf, errMf := EnsureDownloadTarget("", CategoryArchive, SourceMediafire)
	if errMf != nil {
		t.Fatalf("EnsureDownloadTarget(CategoryArchive, mediafire) lỗi: %v", errMf)
	}
	if dirMf != expectedMediafire || !createdMf {
		t.Errorf("Tạo thư mục archives/mediafire thất bại")
	}
	if !IsDirExists(expectedMediafire) {
		t.Errorf("Thư mục %s chưa được tạo thực tế trên đĩa", expectedMediafire)
	}

	// Lần 2 với mediafire: phải bỏ qua
	_, createdMf2, _ := EnsureDownloadTarget("", CategoryArchive, SourceMediafire)
	if createdMf2 {
		t.Errorf("Kỳ vọng created = false khi archives/mediafire đã có sẵn")
	}

	// 3. Kiểm tra Media gốc (media)
	expectedMedia := filepath.Join(tempRoot, "downloads", "media")
	dirMedia, createdMedia, errMedia := EnsureDownloadTarget("", CategoryMedia)
	if errMedia != nil {
		t.Fatalf("EnsureDownloadTarget(CategoryMedia) lỗi: %v", errMedia)
	}
	if dirMedia != expectedMedia || !createdMedia {
		t.Errorf("Tạo thư mục media gốc thất bại")
	}

	// 4. Kiểm tra Media kèm thư mục con nền tảng (media/facebook)
	expectedFb := filepath.Join(tempRoot, "downloads", "media", "facebook")
	dirFb, createdFb, errFb := EnsureDownloadTarget("", CategoryMedia, PlatformFacebook)
	if errFb != nil {
		t.Fatalf("EnsureDownloadTarget(CategoryMedia, facebook) lỗi: %v", errFb)
	}
	if dirFb != expectedFb || !createdFb {
		t.Errorf("Tạo thư mục media/facebook thất bại")
	}

	// 5. Kiểm tra Validation tham số không hợp lệ
	if _, _, err := EnsureDownloadTarget("", "invalid_category"); err == nil {
		t.Errorf("Kỳ vọng báo lỗi khi truyền category không hợp lệ")
	}

	// 6. Kiểm tra chặn đường dẫn nguy hiểm
	if _, _, err := EnsureDownloadTarget("", CategoryArchive, "../outside"); err == nil {
		t.Errorf("Kỳ vọng chặn tên thư mục con có chứa '..'")
	}
}

func TestEnsureDownloadTargetOnDrive(t *testing.T) {
	driveDir := t.TempDir()
	oldDrives := configs.STORAGE_DRIVES
	oldRoot := configs.DEFAULT_ROOT_PATH
	defer func() {
		configs.STORAGE_DRIVES = oldDrives
		configs.DEFAULT_ROOT_PATH = oldRoot
	}()

	configs.DEFAULT_ROOT_PATH = driveDir
	configs.STORAGE_DRIVES = []configs.StorageDrive{
		{ID: "SSD", Name: "SSD", Path: driveDir},
	}

	// Kiểm tra tải file nén trực tiếp vào <DriveRoot>/.tmp-appview/downloads/archives/mediafire
	expected := filepath.Join(driveDir, ".tmp-appview", "downloads", "archives", "mediafire")
	target, created, err := EnsureDownloadTarget("SSD", CategoryArchive, SourceMediafire)
	if err != nil {
		t.Fatalf("EnsureDownloadTarget trên drive lỗi: %v", err)
	}
	if target != expected || !created {
		t.Fatalf("got (%q, %v), want (%q, true)", target, created, expected)
	}
	if !IsDirExists(expected) {
		t.Fatalf("Thư mục %s chưa được tạo thực tế trên drive", expected)
	}

	// Lần 2 trên cùng drive: phải bỏ qua tạo mới
	_, created2, _ := EnsureDownloadTarget("SSD", CategoryArchive, SourceMediafire)
	if created2 {
		t.Fatalf("kỳ vọng created = false ở lần 2")
	}
}
