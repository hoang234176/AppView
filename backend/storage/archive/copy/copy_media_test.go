package copyop

import (
	"os"
	"path/filepath"
	"testing"

	"backend/configs"
)

func TestDetectFileConflict(t *testing.T) {
	tempDir := t.TempDir()

	// 1. Tệp chưa tồn tại -> không xung đột
	hasConflict, available := DetectFileConflict(tempDir, "photo.jpg", false)
	if hasConflict || available != "photo.jpg" {
		t.Fatalf("expected no conflict, got hasConflict=%v, available=%s", hasConflict, available)
	}

	// Tạo tệp photo.jpg
	filePath := filepath.Join(tempDir, "photo.jpg")
	if err := os.WriteFile(filePath, []byte("image-data"), 0644); err != nil {
		t.Fatalf("failed to create file: %v", err)
	}

	// 2. Tệp đã tồn tại (khác thư mục cha) -> xung đột và gợi ý Keep Both "photo (1).jpg"
	hasConflict, available = DetectFileConflict(tempDir, "photo.jpg", false)
	if !hasConflict || available != "photo (1).jpg" {
		t.Fatalf("expected conflict with (1), got hasConflict=%v, available=%s", hasConflict, available)
	}

	// 3. Tệp đã tồn tại trong cùng thư mục cha (isSameFolder=true) -> thống nhất gợi ý "photo (1).jpg"
	hasConflict, available = DetectFileConflict(tempDir, "photo.jpg", true)
	if !hasConflict || available != "photo (1).jpg" {
		t.Fatalf("expected conflict with (1), got hasConflict=%v, available=%s", hasConflict, available)
	}

	// 4. Tạo tiếp photo (1).jpg -> gợi ý tiếp "photo (2).jpg"
	_ = os.WriteFile(filepath.Join(tempDir, "photo (1).jpg"), []byte("image-data-2"), 0644)
	hasConflict, available = DetectFileConflict(tempDir, "photo.jpg", true)
	if !hasConflict || available != "photo (2).jpg" {
		t.Fatalf("expected conflict with (2), got hasConflict=%v, available=%s", hasConflict, available)
	}
}

func TestExecuteCopyPhoto(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	// Tạo ảnh nguồn
	srcFile := filepath.Join(tempDir, "my_picture.jpg")
	_ = os.WriteFile(srcFile, []byte("sample photo bytes"), 0644)

	destParent := filepath.Join(tempDir, "DestFolder")
	_ = os.Mkdir(destParent, 0755)

	// Test 1: Copy bình thường khi chưa trùng tên
	res, err := ExecuteCopyPhoto(PhotoCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "my_picture.jpg",
		DestDrive:     "HDD",
		DestRelFolder: "DestFolder",
		Resolution:    "",
		TaskID:        "test-photo-copy-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Copied || res.Conflict {
		t.Fatalf("expected copied=true, conflict=false, got %+v", res)
	}

	destTarget := filepath.Join(destParent, "my_picture.jpg")
	if _, err := os.Stat(destTarget); os.IsNotExist(err) {
		t.Fatalf("expected copied photo to exist at %s", destTarget)
	}

	// Test 2: Bắn lại copy khi đã có my_picture.jpg ở đích và resolution rỗng -> phải báo Conflict: true
	resConflict, err := ExecuteCopyPhoto(PhotoCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "my_picture.jpg",
		DestDrive:     "HDD",
		DestRelFolder: "DestFolder",
		Resolution:    "",
		TaskID:        "test-photo-copy-2",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !resConflict.Conflict || resConflict.Copied {
		t.Fatalf("expected conflict=true, copied=false, got %+v", resConflict)
	}

	// Test 3: Resolution = "keep_both" -> tạo my_picture (1).jpg
	resKeepBoth, err := ExecuteCopyPhoto(PhotoCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "my_picture.jpg",
		DestDrive:     "HDD",
		DestRelFolder: "DestFolder",
		Resolution:    "keep_both",
		TaskID:        "test-photo-copy-3",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !resKeepBoth.Copied || resKeepBoth.NewName != "my_picture (1).jpg" {
		t.Fatalf("expected copied=true, NewName='my_picture (1).jpg', got %+v", resKeepBoth)
	}

	// Test 4: Resolution = "replace" -> ghi đè
	resReplace, err := ExecuteCopyPhoto(PhotoCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "my_picture.jpg",
		DestDrive:     "HDD",
		DestRelFolder: "DestFolder",
		Resolution:    "replace",
		TaskID:        "test-photo-copy-4",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !resReplace.Copied || resReplace.Conflict {
		t.Fatalf("expected copied=true, conflict=false, got %+v", resReplace)
	}
}

func TestExecuteCopyVideo(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	// Tạo video nguồn
	srcFile := filepath.Join(tempDir, "video.mp4")
	_ = os.WriteFile(srcFile, []byte("sample video mp4 bytes"), 0644)

	destParent := filepath.Join(tempDir, "VideosDest")
	_ = os.Mkdir(destParent, 0755)

	// Test 1: Copy bình thường khi chưa trùng tên
	res, err := ExecuteCopyVideo(VideoCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "video.mp4",
		DestDrive:     "HDD",
		DestRelFolder: "VideosDest",
		Resolution:    "",
		TaskID:        "test-video-copy-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Copied || res.Conflict {
		t.Fatalf("expected copied=true, conflict=false, got %+v", res)
	}

	destTarget := filepath.Join(destParent, "video.mp4")
	if _, err := os.Stat(destTarget); os.IsNotExist(err) {
		t.Fatalf("expected copied video to exist at %s", destTarget)
	}
}
