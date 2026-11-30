package utils

import (
	"os"
	"path/filepath"
	"testing"
)

type mockJobRecord struct {
	ID       string
	JSONPath string
}

func TestIsFileExists(t *testing.T) {
	tempDir := t.TempDir()

	// 1. Thư mục -> Phải trả về false
	if IsFileExists(tempDir) {
		t.Errorf("IsFileExists() phải trả về false đối với thư mục")
	}

	// 2. Tệp không tồn tại -> Phải trả về false
	nonExistent := filepath.Join(tempDir, "missing.json")
	if IsFileExists(nonExistent) {
		t.Errorf("IsFileExists() phải trả về false đối với tệp không tồn tại")
	}

	// 3. Tệp thực tế -> Phải trả về true
	realFile := filepath.Join(tempDir, "test.json")
	if err := os.WriteFile(realFile, []byte("{}"), 0644); err != nil {
		t.Fatalf("Không thể tạo file test: %v", err)
	}
	if !IsFileExists(realFile) {
		t.Errorf("IsFileExists() phải trả về true đối với tệp tồn tại thực tế")
	}
}

func TestFilterExistingFiles(t *testing.T) {
	tempDir := t.TempDir()

	file1 := filepath.Join(tempDir, "file1.json")
	file2 := filepath.Join(tempDir, "file2.json")
	fileMissing := filepath.Join(tempDir, "missing.json")

	_ = os.WriteFile(file1, []byte("{}"), 0644)
	_ = os.WriteFile(file2, []byte("{}"), 0644)

	paths := []string{file1, fileMissing, file2}
	existing, missing := FilterExistingFiles(paths)

	if len(existing) != 2 {
		t.Errorf("Kỳ vọng 2 file tồn tại, nhận %d", len(existing))
	}
	if len(missing) != 1 || missing[0] != fileMissing {
		t.Errorf("Kỳ vọng phát hiện đúng 1 file bị mất: %s", fileMissing)
	}
}

func TestPruneMissingRecords(t *testing.T) {
	tempDir := t.TempDir()

	// Tạo 2 file JSON thật
	real1 := filepath.Join(tempDir, "job1.json")
	real2 := filepath.Join(tempDir, "job2.json")
	missing := filepath.Join(tempDir, "deleted_by_user.json")

	_ = os.WriteFile(real1, []byte("{}"), 0644)
	_ = os.WriteFile(real2, []byte("{}"), 0644)

	// Mô phỏng 3 bản ghi trong DB
	records := []mockJobRecord{
		{ID: "job-1", JSONPath: real1},
		{ID: "job-2", JSONPath: missing}, // Giả lập user đã xóa file này ngoài Finder!
		{ID: "job-3", JSONPath: real2},
	}

	// Danh sách theo dõi các ID bị xóa khỏi DB
	var deletedFromDB []string

	validRecords, err := PruneMissingRecords(
		records,
		func(r mockJobRecord) string { return r.JSONPath },
		func(r mockJobRecord) error {
			// Callback mô phỏng lệnh DELETE FROM db WHERE id = r.ID
			deletedFromDB = append(deletedFromDB, r.ID)
			return nil
		},
	)

	if err != nil {
		t.Fatalf("PruneMissingRecords gặp lỗi: %v", err)
	}

	// 1. Chỉ còn 2 bản ghi hợp lệ
	if len(validRecords) != 2 {
		t.Errorf("Kỳ vọng 2 bản ghi hợp lệ, nhưng nhận %d", len(validRecords))
	}
	if validRecords[0].ID != "job-1" || validRecords[1].ID != "job-3" {
		t.Errorf("Danh sách bản ghi hợp lệ không khớp")
	}

	// 2. Bản ghi bị xóa ngoài đĩa phải được gọi xóa khỏi DB
	if len(deletedFromDB) != 1 || deletedFromDB[0] != "job-2" {
		t.Errorf("Kỳ vọng tự động xóa job-2 khỏi DB, nhưng nhận: %v", deletedFromDB)
	}
}

func TestScanExistingJobFiles(t *testing.T) {
	tempDir := t.TempDir()

	// Tạo các file hợp lệ và file tạm rác
	job1 := filepath.Join(tempDir, "job1.json")
	job2 := filepath.Join(tempDir, "job2.JSON")
	tmpFile := filepath.Join(tempDir, "job1.json.tmp.123")
	txtFile := filepath.Join(tempDir, "notes.txt")

	_ = os.WriteFile(job1, []byte("{}"), 0644)
	_ = os.WriteFile(job2, []byte("{}"), 0644)
	_ = os.WriteFile(tmpFile, []byte("{}"), 0644)
	_ = os.WriteFile(txtFile, []byte("text"), 0644)

	scanned, err := ScanExistingJobFiles(tempDir)
	if err != nil {
		t.Fatalf("ScanExistingJobFiles thất bại: %v", err)
	}

	// Chỉ lấy đúng 2 file JSON, bỏ qua .tmp và .txt
	if len(scanned) != 2 {
		t.Errorf("Kỳ vọng quét được 2 file .json, nhưng nhận được %d", len(scanned))
	}
}
