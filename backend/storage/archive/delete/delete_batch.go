package deleteop

import (
	"errors"
	"os"
	"path/filepath"
	"strings"

	"backend/configs"
)

// BatchDeleteItem chứa thông tin từng mục cần xóa trong phiên xóa hàng loạt
type BatchDeleteItem struct {
	Path string `json:"path"`
	Type string `json:"type"` // "folder" | "picture" | "video" | "file"
}

// BatchDeleteParams chứa tham số đầu vào cho tác vụ xóa hàng loạt
type BatchDeleteParams struct {
	Drive string            `json:"drive"`
	Items []BatchDeleteItem `json:"items"`
}

// BatchDeleteItemResult chứa kết quả xóa của từng mục riêng biệt
type BatchDeleteItemResult struct {
	Path    string `json:"path"`
	Type    string `json:"type"`
	Deleted bool   `json:"deleted"`
	Error   string `json:"error,omitempty"`
}

// BatchDeleteOutput chứa kết quả tổng hợp của toàn bộ phiên xóa hàng loạt
type BatchDeleteOutput struct {
	Drive        string                  `json:"drive"`
	TotalItems   int                     `json:"total_items"`
	DeletedItems int                     `json:"deleted_items"`
	FailedItems  int                     `json:"failed_items"`
	Results      []BatchDeleteItemResult `json:"results"`
}

// ExecuteDeleteBatchItem thực hiện xóa 1 mục đơn lẻ trong phiên xóa hàng loạt
func ExecuteDeleteBatchItem(drive, relPath, itemType string) BatchDeleteItemResult {
	targetRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(relPath)))
	if targetRelPath == "." || targetRelPath == "/" || targetRelPath == "" {
		return BatchDeleteItemResult{
			Path:    relPath,
			Type:    itemType,
			Deleted: false,
			Error:   "cannot delete root drive path",
		}
	}

	normType := strings.ToLower(strings.TrimSpace(itemType))
	if normType == "" {
		rootPath := configs.ResolveDriveRoot(drive)
		fullPath := filepath.Join(rootPath, targetRelPath)
		if fi, err := os.Stat(fullPath); err == nil && !fi.IsDir() {
			normType = "file"
		} else {
			normType = "folder"
		}
	}

	var deleted bool
	var err error

	switch normType {
	case "picture", "photo", "image", "file":
		out, delErr := ExecuteDeletePhoto(PhotoDeleteParams{
			Drive: drive,
			Path:  targetRelPath,
		})
		if out != nil {
			deleted = out.Deleted
		}
		err = delErr
	case "video":
		out, delErr := ExecuteDeleteVideo(VideoDeleteParams{
			Drive: drive,
			Path:  targetRelPath,
		})
		if out != nil {
			deleted = out.Deleted
		}
		err = delErr
	default: // folder
		out, delErr := ExecuteDeleteFolder(FolderDeleteParams{
			Drive: drive,
			Path:  targetRelPath,
		})
		if out != nil {
			deleted = out.Deleted
		}
		err = delErr
	}

	errStr := ""
	if err != nil {
		errStr = err.Error()
	}

	return BatchDeleteItemResult{
		Path:    targetRelPath,
		Type:    normType,
		Deleted: deleted,
		Error:   errStr,
	}
}

// ExecuteDeleteBatch duyệt và xóa danh sách các mục (hỗ trợ cả thư mục, hình ảnh, video hỗn hợp)
func ExecuteDeleteBatch(params BatchDeleteParams) (*BatchDeleteOutput, error) {
	drive := strings.TrimSpace(params.Drive)
	if drive == "" {
		drive = "HDD"
	}

	if len(params.Items) == 0 {
		return nil, errors.New("items list cannot be empty")
	}

	results := make([]BatchDeleteItemResult, 0, len(params.Items))
	deletedCount := 0
	failedCount := 0

	for _, item := range params.Items {
		res := ExecuteDeleteBatchItem(drive, item.Path, item.Type)
		if res.Deleted {
			deletedCount++
		} else {
			failedCount++
		}
		results = append(results, res)
	}

	return &BatchDeleteOutput{
		Drive:        drive,
		TotalItems:   len(params.Items),
		DeletedItems: deletedCount,
		FailedItems:  failedCount,
		Results:      results,
	}, nil
}
