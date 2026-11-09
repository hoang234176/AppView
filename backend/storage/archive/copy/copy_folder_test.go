package copyop

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"backend/configs"
)

func TestDetectFolderConflict(t *testing.T) {
	tempDir := t.TempDir()

	// 1. Thư mục chưa tồn tại -> không xung đột
	hasConflict, available := DetectFolderConflict(tempDir, "TestFolder", false)
	if hasConflict || available != "TestFolder" {
		t.Fatalf("expected no conflict, got hasConflict=%v, available=%s", hasConflict, available)
	}

	// Tạo thư mục TestFolder
	folderPath := filepath.Join(tempDir, "TestFolder")
	if err := os.Mkdir(folderPath, 0755); err != nil {
		t.Fatalf("failed to mkdir: %v", err)
	}

	// 2. Thư mục đã tồn tại (khác thư mục cha) -> xung đột và gợi ý Keep Both "(1)"
	hasConflict, available = DetectFolderConflict(tempDir, "TestFolder", false)
	if !hasConflict || available != "TestFolder (1)" {
		t.Fatalf("expected conflict with (1), got hasConflict=%v, available=%s", hasConflict, available)
	}

	// 3. Thư mục đã tồn tại trong cùng thư mục cha (isSameFolder=true) -> thống nhất gợi ý "TestFolder (1)"
	hasConflict, available = DetectFolderConflict(tempDir, "TestFolder", true)
	if !hasConflict || available != "TestFolder (1)" {
		t.Fatalf("expected conflict with (1), got hasConflict=%v, available=%s", hasConflict, available)
	}
}

func TestExecuteCopyFolder(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	// Tạo nguồn: SourceFolder chứa file1.txt
	srcDir := filepath.Join(tempDir, "SourceFolder")
	_ = os.Mkdir(srcDir, 0755)
	_ = os.WriteFile(filepath.Join(srcDir, "file1.txt"), []byte("content from source"), 0644)

	destParent := filepath.Join(tempDir, "DestParent")
	_ = os.Mkdir(destParent, 0755)

	// Test 1: Copy bình thường khi chưa trùng tên
	res, err := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "DestParent",
		Resolution:    "",
		TaskID:        "test-copy-1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Copied || res.Conflict {
		t.Fatalf("expected copied=true, conflict=false, got %+v", res)
	}

	copiedTarget := filepath.Join(destParent, "SourceFolder")
	if _, err := os.Stat(copiedTarget); os.IsNotExist(err) {
		t.Fatalf("expected copied target to exist")
	}

	// Test 2: Bắn lại copy khi đã có SourceFolder ở đích và resolution rỗng -> phải báo Conflict: true
	resConflict, err := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "DestParent",
		Resolution:    "",
		TaskID:        "test-copy-2",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !resConflict.Conflict || resConflict.Copied {
		t.Fatalf("expected conflict=true, copied=false, got %+v", resConflict)
	}

	// Test 3: Resolution = "merge"
	// Thêm 1 file phụ ở thư mục đích: extra.txt
	_ = os.WriteFile(filepath.Join(copiedTarget, "extra.txt"), []byte("extra file"), 0644)
	// Sửa file1.txt ở nguồn với nội dung mới
	time.Sleep(10 * time.Millisecond) // đảm bảo modTime khác biệt
	_ = os.WriteFile(filepath.Join(srcDir, "file1.txt"), []byte("modified content from source"), 0644)

	resMerge, err := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "DestParent",
		Resolution:    "merge",
		TaskID:        "test-copy-merge",
	})
	if err != nil {
		t.Fatalf("unexpected merge error: %v", err)
	}
	if !resMerge.Copied {
		t.Fatalf("expected merge copied=true")
	}

	// Kiểm tra: file1.txt phải có nội dung mới, và extra.txt vẫn phải còn nguyên
	file1Content, _ := os.ReadFile(filepath.Join(copiedTarget, "file1.txt"))
	if string(file1Content) != "modified content from source" {
		t.Fatalf("expected updated content, got %s", string(file1Content))
	}
	if _, err := os.Stat(filepath.Join(copiedTarget, "extra.txt")); os.IsNotExist(err) {
		t.Fatalf("expected extra.txt to be preserved during merge")
	}

	// Test 4: Resolution = "replace"
	resReplace, err := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "DestParent",
		Resolution:    "replace",
		TaskID:        "test-copy-replace",
	})
	if err != nil {
		t.Fatalf("unexpected replace error: %v", err)
	}
	if !resReplace.Copied {
		t.Fatalf("expected replace copied=true")
	}

	// extra.txt phải bị xóa vì replace đã gỡ bỏ hoàn toàn thư mục cũ
	if _, err := os.Stat(filepath.Join(copiedTarget, "extra.txt")); err == nil {
		t.Fatalf("expected extra.txt to be deleted during replace")
	}

	// Test 5: Resolution = "keep_both"
	resKeepBoth, err := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "DestParent",
		Resolution:    "keep_both",
		TaskID:        "test-copy-keep-both",
	})
	if err != nil {
		t.Fatalf("unexpected keep_both error: %v", err)
	}
	if !resKeepBoth.Copied || resKeepBoth.NewName != "SourceFolder (1)" {
		t.Fatalf("expected SourceFolder (1), got %s", resKeepBoth.NewName)
	}
	if _, err := os.Stat(filepath.Join(destParent, "SourceFolder (1)")); os.IsNotExist(err) {
		t.Fatalf("expected SourceFolder (1) to exist on disk")
	}

	// Test 6: Báo lỗi sớm khi replace thư mục với chính nó trong cùng vị trí (isSameFolder)
	_, errReplaceSelf := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "",
		Resolution:    "replace",
		TaskID:        "test-copy-replace-self",
	})
	if errReplaceSelf == nil || !strings.Contains(errReplaceSelf.Error(), "CANNOT_REPLACE_SELF") {
		t.Fatalf("expected CANNOT_REPLACE_SELF error, got %v", errReplaceSelf)
	}

	// Test 7: Báo lỗi sớm khi merge thư mục với chính nó trong cùng vị trí (isSameFolder)
	_, errMergeSelf := ExecuteCopyFolder(FolderCopyParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "SourceFolder",
		DestDrive:     "HDD",
		DestRelFolder: "",
		Resolution:    "merge",
		TaskID:        "test-copy-merge-self",
	})
	if errMergeSelf == nil || !strings.Contains(errMergeSelf.Error(), "CANNOT_MERGE_SELF") {
		t.Fatalf("expected CANNOT_MERGE_SELF error, got %v", errMergeSelf)
	}
}
