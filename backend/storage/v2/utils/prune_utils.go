package utils

import (
	"os"
	"path/filepath"
	"strings"
)

// IsFileExists kiểm tra một đường dẫn có tồn tại thực tế trên đĩa và là một tệp tin (không phải thư mục).
func IsFileExists(path string) bool {
	cleanPath := strings.TrimSpace(path)
	if cleanPath == "" {
		return false
	}

	info, err := os.Stat(cleanPath)
	if err != nil {
		return false
	}
	return !info.IsDir()
}

// FilterExistingFiles duyệt qua một danh sách đường dẫn tệp tin:
// - existing: danh sách các tệp thực sự còn tồn tại trên đĩa.
// - missing: danh sách các tệp đã bị người dùng xóa thủ công hoặc không tìm thấy.
func FilterExistingFiles(paths []string) (existing []string, missing []string) {
	existing = make([]string, 0, len(paths))
	missing = make([]string, 0, len(paths))

	for _, p := range paths {
		if IsFileExists(p) {
			existing = append(existing, p)
		} else {
			missing = append(missing, p)
		}
	}

	return existing, missing
}

// PruneMissingRecords là hàm cốt lõi phục vụ cơ chế tự làm sạch (Self-Cleaning):
// Nhận vào một danh sách các bản ghi (ví dụ đọc từ DB Index):
// - getPath: hàm lấy ra đường dẫn file JSON tương ứng của bản ghi.
// - onMissing: hàm callback được gọi khi phát hiện file JSON đã bị xóa mất (ví dụ: thực thi lệnh DELETE FROM db WHERE id = ...).
// Trả về danh sách các bản ghi hợp lệ (file JSON còn tồn tại) và lỗi nếu có trong quá trình dọn dẹp.
func PruneMissingRecords[T any](
	records []T,
	getPath func(record T) string,
	onMissing func(record T) error,
) ([]T, error) {
	validRecords := make([]T, 0, len(records))

	for _, record := range records {
		filePath := getPath(record)
		if IsFileExists(filePath) {
			validRecords = append(validRecords, record)
		} else {
			// File JSON đã bị xóa trên đĩa -> Kích hoạt dọn dẹp ngầm
			if onMissing != nil {
				if err := onMissing(record); err != nil {
					return nil, err
				}
			}
		}
	}

	return validRecords, nil
}

// ScanExistingJobFiles quét một thư mục bất kỳ (ví dụ thư mục jobs/), lọc ra tất cả các tệp JSON hợp lệ:
// Tự động bỏ qua các tệp tạm (.tmp) sinh ra trong quá trình ghi file an toàn.
func ScanExistingJobFiles(dir string) ([]string, error) {
	cleanDir := strings.TrimSpace(dir)
	if !IsDirExists(cleanDir) {
		return []string{}, nil
	}

	entries, err := os.ReadDir(cleanDir)
	if err != nil {
		return nil, err
	}

	var jsonFiles []string
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		// Chỉ lấy file kết thúc bằng .json và không chứa tiền tố/hậu tố .tmp
		if strings.HasSuffix(strings.ToLower(name), ".json") && !strings.Contains(name, ".tmp") {
			jsonFiles = append(jsonFiles, filepath.Join(cleanDir, name))
		}
	}

	return jsonFiles, nil
}
