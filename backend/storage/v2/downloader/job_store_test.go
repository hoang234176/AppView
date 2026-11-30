package downloader

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"backend/metadata"
)

func TestCalculateRequiredSpace(t *testing.T) {
	// 500MB
	halfGB := int64(500 * 1024 * 1024)
	reqHalf := CalculateRequiredSpace(halfGB)
	expectedHalf := halfGB + int64(float64(halfGB)*1.1) + (200 * 1024 * 1024)
	if reqHalf != expectedHalf {
		t.Errorf("500MB space requirement: got %d, want %d", reqHalf, expectedHalf)
	}

	// 5GB
	fiveGB := int64(5 * 1024 * 1024 * 1024)
	reqFive := CalculateRequiredSpace(fiveGB)
	expectedFive := fiveGB + int64(float64(fiveGB)*1.1) + (1024 * 1024 * 1024)
	if reqFive != expectedFive {
		t.Errorf("5GB space requirement: got %d, want %d", reqFive, expectedFive)
	}
}

func TestResolveJobJSONPath(t *testing.T) {
	path := ResolveJobJSONPath("", "job-1")
	if !strings.HasSuffix(path, filepath.Join(".tmp-appview", "metadata", "jobs", "job-1.json")) {
		t.Errorf("got %q, want suffix %q", path, filepath.Join(".tmp-appview", "metadata", "jobs", "job-1.json"))
	}
}

func TestWriteAndReadJobJSON(t *testing.T) {
	tempDir := t.TempDir()
	jsonPath := filepath.Join(tempDir, "job-101.json")

	now := time.Now().Unix()
	meta := JobMetadata{
		JobID:           "job-101",
		Drive:           "SSD",
		Source:          "mediafire",
		URL:             "http://example.com/file.zip",
		Filename:        "file.zip",
		FilePath:        filepath.Join(tempDir, "file.zip"),
		PartPath:        filepath.Join(tempDir, "file.zip.part"),
		TotalBytes:      5000000,
		DownloadedBytes: 2500000,
		Status:          "downloading",
		Speed:           1024000,
		CreatedAt:       now,
		UpdatedAt:       now,
	}

	if err := WriteJobJSON(jsonPath, meta); err != nil {
		t.Fatalf("WriteJobJSON error: %v", err)
	}

	readMeta, err := ReadJobJSON(jsonPath)
	if err != nil {
		t.Fatalf("ReadJobJSON error: %v", err)
	}

	if readMeta.JobID != meta.JobID || readMeta.TotalBytes != meta.TotalBytes || readMeta.Status != meta.Status {
		t.Errorf("read meta mismatch: got %+v, want %+v", readMeta, meta)
	}
}

func TestSyncJobIndexAndFallback(t *testing.T) {
	tempDir := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempDir)
	metadata.ResetDBForTest()

	jobID := "job-fallback-test"
	jsonPath := filepath.Join(tempDir, "downloads", "job.json")

	meta := JobMetadata{
		JobID:           jobID,
		Drive:           "HDD",
		Source:          "archive",
		URL:             "http://example.com/test.zip",
		Filename:        "test.zip",
		FilePath:        filepath.Join(tempDir, "downloads", "test.zip"),
		TotalBytes:      1000,
		DownloadedBytes: 1000,
		Status:          "completed",
		CreatedAt:       time.Now().Unix(),
		UpdatedAt:       time.Now().Unix(),
	}

	if err := WriteJobJSON(jsonPath, meta); err != nil {
		t.Fatalf("WriteJobJSON error: %v", err)
	}

	if err := SyncJobIndex(meta, jsonPath); err != nil {
		t.Fatalf("SyncJobIndex error: %v", err)
	}

	// Verify DB pointer
	idx, err := metadata.GetDownloadJobIndex(jobID)
	if err != nil {
		t.Fatalf("GetDownloadJobIndex error: %v", err)
	}
	if idx.JobID != jobID || idx.JSONPath != jsonPath || idx.Status != "completed" {
		t.Errorf("DB index mismatch: got %+v", idx)
	}

	// Test Registry.GetSnapshot fallback
	reg := GetRegistry()
	snap, found := reg.GetSnapshot(jobID)
	if !found {
		t.Fatal("expected GetSnapshot to find job via DB fallback")
	}
	if snap.JobID != jobID || snap.Status != "completed" || snap.Progress != 100 {
		t.Errorf("snapshot mismatch: got %+v", snap)
	}
}

func TestCleanStagingFiles(t *testing.T) {
	tempDir := t.TempDir()
	partPath := filepath.Join(tempDir, "test.part")
	if err := os.WriteFile(partPath, []byte("temp"), 0644); err != nil {
		t.Fatalf("failed to create test part: %v", err)
	}

	CleanStagingFiles(partPath)

	if _, err := os.Stat(partPath); !os.IsNotExist(err) {
		t.Errorf("expected part file to be deleted")
	}
}
