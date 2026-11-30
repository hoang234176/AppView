package downloader

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"backend/configs"
	"backend/metadata"
	v2utils "backend/v2/utils"
)

// JobMetadata chứa toàn bộ thông tin chi tiết của một tác vụ tải về, lưu trực tiếp thành tệp JSON trên ổ đĩa đích.
type JobMetadata struct {
	JobID           string `json:"jobId"`
	Drive           string `json:"drive"`
	Source          string `json:"source"`
	URL             string `json:"url"`
	Filename        string `json:"filename"`
	FilePath        string `json:"filePath"`
	PartPath        string `json:"partPath"`
	TotalBytes      int64  `json:"totalBytes"`
	DownloadedBytes int64  `json:"downloadedBytes"`
	Status          string `json:"status"` // "downloading" | "completed" | "failed" | "cancelled"
	Speed           int64  `json:"speed"`
	ErrorReason     string `json:"errorReason,omitempty"`
	CreatedAt       int64  `json:"createdAt"`
	UpdatedAt       int64  `json:"updatedAt"`
}

// ResolveJobMetadataDir trả về đường dẫn thư mục chứa tệp JSON thông tin tác vụ:
// <DriveRoot>/.tmp-appview/metadata/jobs (hoặc ~/.tmp-appview/metadata/jobs)
func ResolveJobMetadataDir(driveID ...string) (string, error) {
	metaDir, err := v2utils.GetMetadataDir(driveID...)
	if err != nil {
		return "", err
	}
	return filepath.Join(metaDir, "jobs"), nil
}

// ResolveJobJSONPath trả về đường dẫn tệp JSON riêng biệt của tác vụ theo JobID:
// <DriveRoot>/.tmp-appview/metadata/jobs/<jobID>.json
func ResolveJobJSONPath(driveID, jobID string) string {
	cleanJob := strings.TrimSpace(jobID)
	if cleanJob == "" {
		cleanJob = "default"
	}
	jobsDir, err := ResolveJobMetadataDir(driveID)
	if err != nil {
		return filepath.Join(os.TempDir(), ".tmp-appview", "metadata", "jobs", cleanJob+".json")
	}
	return filepath.Join(jobsDir, cleanJob+".json")
}

// WriteJobJSON ghi an toàn tệp JSON ra đĩa theo cơ chế Atomic Write (ghi tệp tạm rồi đổi tên).
func WriteJobJSON(jsonPath string, meta JobMetadata) error {
	cleanPath := filepath.Clean(jsonPath)
	dir := filepath.Dir(cleanPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("không thể tạo thư mục chứa metadata: %w", err)
	}

	data, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return fmt.Errorf("không thể mã hóa JSON metadata: %w", err)
	}

	tmpPath := cleanPath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return fmt.Errorf("không thể ghi tệp metadata tạm: %w", err)
	}

	if err := os.Rename(tmpPath, cleanPath); err != nil {
		_ = os.Remove(tmpPath)
		return fmt.Errorf("không thể hoàn tất ghi atomic JSON metadata: %w", err)
	}

	return nil
}

// ReadJobJSON đọc và giải mã dữ liệu chi tiết từ tệp job.json.
func ReadJobJSON(jsonPath string) (JobMetadata, error) {
	data, err := os.ReadFile(filepath.Clean(jsonPath))
	if err != nil {
		return JobMetadata{}, fmt.Errorf("không thể đọc tệp job.json: %w", err)
	}

	var meta JobMetadata
	if err := json.Unmarshal(data, &meta); err != nil {
		return JobMetadata{}, fmt.Errorf("tệp job.json bị lỗi định dạng: %w", err)
	}

	return meta, nil
}

// CalculateRequiredSpace tính toán dung lượng đĩa tối thiểu cần có để tải và giải nén tệp an toàn:
// FileSize (file nén) + ExtractedSize (x1.1 cho ảnh/video) + Buffer an toàn cố định (200MB - 1GB)
func CalculateRequiredSpace(fileSizeBytes int64) int64 {
	if fileSizeBytes <= 0 {
		return 0
	}

	// Dung lượng ước lượng sau khi giải nén (ảnh/video nén nhẹ ~ 110%)
	extractedBytes := int64(float64(fileSizeBytes) * 1.1)

	// Đệm an toàn động cho hệ điều hành: tối thiểu 200MB, tối đa 1GB
	var bufferBytes int64 = 200 * 1024 * 1024
	if fileSizeBytes >= 5*1024*1024*1024 { // >= 5GB
		bufferBytes = 1024 * 1024 * 1024 // 1GB buffer
	} else if fileSizeBytes >= 1024*1024*1024 { // >= 1GB
		bufferBytes = 500 * 1024 * 1024 // 500MB buffer
	}

	return fileSizeBytes + extractedBytes + bufferBytes
}

func formatBytes(bytes int64) string {
	if bytes <= 0 {
		return "0 B"
	}
	const unit = 1024
	if bytes < unit {
		return fmt.Sprintf("%d B", bytes)
	}
	div, exp := int64(unit), 0
	for n := bytes / unit; n >= unit; n /= unit {
		div *= unit
		exp++
	}
	return fmt.Sprintf("%.1f %cB", float64(bytes)/float64(div), "KMGTPE"[exp])
}

// CheckDriveCapacity kiểm tra dung lượng khả dụng của ổ đĩa đích trước khi cấp phát tải tệp.
func CheckDriveCapacity(driveID string, requiredBytes int64) error {
	if requiredBytes <= 0 {
		return nil
	}

	cleanDrive := strings.TrimSpace(driveID)
	driveRoot := configs.ResolveDriveRoot(cleanDrive)
	if strings.TrimSpace(driveRoot) == "" {
		return nil
	}

	_, avail, _, ok := configs.ReadDiskUsage(driveRoot)
	if !ok || avail <= 0 {
		return nil
	}

	neededBytes := CalculateRequiredSpace(requiredBytes)
	if avail < neededBytes {
		return fmt.Errorf("ổ đĩa %s không đủ dung lượng khả dụng: còn %s, tệp yêu cầu tối thiểu %s (bao gồm tệp nén và dữ liệu giải nén)",
			cleanDrive, formatBytes(avail), formatBytes(neededBytes))
	}

	return nil
}

// SyncJobIndex ghi hoặc cập nhật pointer tra cứu nhanh trong cơ sở dữ liệu SQLite.
func SyncJobIndex(meta JobMetadata, jsonPath string) error {
	return metadata.UpsertDownloadJobIndex(meta.JobID, meta.Drive, meta.Status, jsonPath)
}

// CleanStagingFiles dọn dẹp các tệp tạm trên đĩa (như tệp .part khi bị hủy) để tránh rác đĩa.
func CleanStagingFiles(partPath string) {
	cleanPath := strings.TrimSpace(partPath)
	if cleanPath != "" {
		_ = os.Remove(cleanPath)
	}
}

// SafeNowTimestamp trả về thời gian Unix hiện tại tính theo giây.
func SafeNowTimestamp() int64 {
	return time.Now().Unix()
}
