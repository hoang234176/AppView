package utils

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"backend/configs"
)

// DownloadCategory định nghĩa danh mục tải cấp 1 (chỉ gồm archives và media).
type DownloadCategory string

const (
	CategoryArchive DownloadCategory = "archives"
	CategoryMedia   DownloadCategory = "media"
)

// Các hằng số nguồn tải tệp nén (Archive Sources) khi truyền thêm tham số phụ.
const (
	SourceMediafire = "mediafire"
)

// Các hằng số nền tảng media (Media Platforms) khi truyền thêm tham số phụ.
const (
	PlatformFacebook  = "facebook"
	PlatformTelegram  = "telegram"
	PlatformX         = "x"
	PlatformInstagram = "instagram"
	PlatformYouTube   = "youtube"
)

// GetAppViewStateDir trả về đường dẫn thư mục gốc trạng thái của AppView (~/.tmp-appview).
// Ưu tiên đọc từ biến môi trường STORAGE_STATE_DIR hoặc APPVIEW_STATE_DIR nếu có cấu hình.
func GetAppViewStateDir() (string, error) {
	if configured := strings.TrimSpace(os.Getenv("STORAGE_STATE_DIR")); configured != "" {
		return filepath.Clean(configured), nil
	}
	if configured := strings.TrimSpace(os.Getenv("APPVIEW_STATE_DIR")); configured != "" {
		return filepath.Clean(configured), nil
	}

	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("không thể xác định thư mục người dùng: %w", err)
	}
	return filepath.Join(home, ".tmp-appview"), nil
}

// GetMetadataDir trả về đường dẫn tới thư mục gốc "metadata":
// - Nếu có truyền driveID: Trỏ thẳng vào <DriveRoot>/.tmp-appview/metadata trên ổ đĩa đích.
// - Nếu không truyền driveID hoặc để trống: Fallback về ~/.tmp-appview/metadata trên máy cục bộ.
func GetMetadataDir(driveID ...string) (string, error) {
	if len(driveID) > 0 && strings.TrimSpace(driveID[0]) != "" {
		cleanID := strings.TrimSpace(driveID[0])
		for _, d := range configs.STORAGE_DRIVES {
			if strings.EqualFold(d.ID, cleanID) || strings.EqualFold(d.Name, cleanID) {
				driveRoot := configs.ResolveDriveRoot(cleanID)
				if strings.TrimSpace(driveRoot) != "" {
					return filepath.Join(filepath.Clean(driveRoot), ".tmp-appview", "metadata"), nil
				}
			}
		}
	}

	root, err := GetAppViewStateDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(root, "metadata"), nil
}

// GetDownloadsDir trả về đường dẫn tới thư mục gốc "downloads":
// - Nếu có truyền driveID: Trỏ thẳng vào <DriveRoot>/.tmp-appview/downloads trên ổ đĩa đích.
// - Nếu không truyền driveID hoặc để trống: Fallback về ~/.tmp-appview/downloads trên máy cục bộ.
func GetDownloadsDir(driveID ...string) (string, error) {
	if len(driveID) > 0 && strings.TrimSpace(driveID[0]) != "" {
		cleanID := strings.TrimSpace(driveID[0])
		for _, d := range configs.STORAGE_DRIVES {
			if strings.EqualFold(d.ID, cleanID) || strings.EqualFold(d.Name, cleanID) {
				driveRoot := configs.ResolveDriveRoot(cleanID)
				if strings.TrimSpace(driveRoot) != "" {
					return filepath.Join(filepath.Clean(driveRoot), ".tmp-appview", "downloads"), nil
				}
			}
		}
	}

	root, err := GetAppViewStateDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(root, "downloads"), nil
}

// IsDirExists kiểm tra xem đường dẫn đã tồn tại và thực sự là một thư mục hay chưa.
func IsDirExists(path string) bool {
	info, err := os.Stat(path)
	if err != nil {
		return false
	}
	return info.IsDir()
}

// EnsureDir là hàm tiện ích cốt lõi: kiểm tra thư mục bất kỳ:
// - Nếu đã tồn tại: Bỏ qua (skip), trả về (false, nil).
// - Nếu chưa có: Tạo mới với quyền 0755, trả về (true, nil).
func EnsureDir(dir string) (bool, error) {
	if IsDirExists(dir) {
		return false, nil
	}

	if err := os.MkdirAll(dir, 0755); err != nil {
		return false, fmt.Errorf("không thể tạo thư mục tại %s: %w", dir, err)
	}

	return true, nil
}

// ResolveDownloadTarget xác định đường dẫn đích dựa trên ổ đĩa đích và danh mục:
// - driveID: Định danh ổ đĩa đích ("HDD", "SSD", ...). Để trống nếu muốn dùng fallback OS.
// - category: CategoryArchive ("archives") hoặc CategoryMedia ("media").
// - subDir (tùy chọn): nguồn tệp nén (như "mediafire") hoặc nền tảng media (như "facebook", "youtube").
func ResolveDownloadTarget(driveID string, category DownloadCategory, subDir ...string) (string, error) {
	if category != CategoryArchive && category != CategoryMedia {
		return "", fmt.Errorf("danh mục tải không hợp lệ: %q (chỉ chấp nhận 'archives' hoặc 'media')", category)
	}

	downloadsDir, err := GetDownloadsDir(driveID)
	if err != nil {
		return "", err
	}

	target := filepath.Join(downloadsDir, string(category))

	// Nếu có truyền thêm tham số thư mục con (ví dụ archives/mediafire hoặc archives/mediafire/<job_id>)
	for _, sub := range subDir {
		trimmed := strings.TrimSpace(sub)
		if trimmed == "" {
			continue
		}
		cleanSub := filepath.Clean(trimmed)
		if cleanSub == "." || cleanSub == ".." || strings.Contains(cleanSub, "..") || strings.Contains(cleanSub, "/") || strings.Contains(cleanSub, "\\") {
			return "", fmt.Errorf("tên thư mục con không hợp lệ: %q", sub)
		}
		target = filepath.Join(target, cleanSub)
	}

	return target, nil
}

// EnsureDownloadTarget kiểm tra và tạo thư mục tải trực tiếp trên ổ đĩa đích:
// - driveID: Định danh ổ đĩa đích ("HDD", "SSD", ...).
// - category: CategoryArchive hoặc CategoryMedia.
// - subDir (tùy chọn): SourceMediafire khi tải file nén, hoặc PlatformFacebook... khi tải media.
// Trả về: (path, created, error)
//   - Nếu thư mục đã tồn tại: Bỏ qua (skip), trả về (path, false, nil).
//   - Nếu chưa có: Tạo mới an toàn, trả về (path, true, nil).
func EnsureDownloadTarget(driveID string, category DownloadCategory, subDir ...string) (string, bool, error) {
	targetPath, err := ResolveDownloadTarget(driveID, category, subDir...)
	if err != nil {
		return "", false, err
	}

	created, err := EnsureDir(targetPath)
	if err != nil {
		return "", false, err
	}

	return targetPath, created, nil
}
