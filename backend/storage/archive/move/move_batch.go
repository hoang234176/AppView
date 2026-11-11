package moveop

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"backend/configs"
)

// BatchMoveItem chứa thông tin của một mục cần di chuyển
type BatchMoveItem struct {
	Path string `json:"path"`
	Type string `json:"type,omitempty"` // "folder", "picture", "video", "file"
}

// BatchMoveParams chứa tham số đầu vào cho tác vụ di chuyển hàng loạt
type BatchMoveParams struct {
	SrcDrive      string          `json:"src_drive"`
	DestDrive     string          `json:"dest_drive"`
	DestRelFolder string          `json:"dest_folder"`
	Resolution    string          `json:"resolution,omitempty"` // "overwrite", "keep_both", etc.
	TaskID        string          `json:"task_id,omitempty"`
	Items         []BatchMoveItem `json:"items"`
}

// BatchMoveItemResult chứa kết quả di chuyển của từng mục đơn lẻ
type BatchMoveItemResult struct {
	Path         string `json:"path"`
	Type         string `json:"type"`
	Moved        bool   `json:"moved"`
	NewPath      string `json:"new_path,omitempty"`
	Conflict     bool   `json:"conflict,omitempty"`
	ConflictItem string `json:"conflict_item,omitempty"`
	Error        string `json:"error,omitempty"`
}

// BatchMoveOutput chứa kết quả tổng hợp của toàn bộ phiên di chuyển
type BatchMoveOutput struct {
	SrcDrive     string                `json:"src_drive"`
	DestDrive    string                `json:"dest_drive"`
	DestFolder   string                `json:"dest_folder"`
	TotalItems   int                   `json:"total_items"`
	MovedItems   int                   `json:"moved_items"`
	FailedItems  int                   `json:"failed_items"`
	Conflict     bool                  `json:"conflict,omitempty"`
	ConflictItem string                `json:"conflict_item,omitempty"`
	Results      []BatchMoveItemResult `json:"results"`
}

// normalizeBatchMoveParams chuẩn hóa tham số đầu vào và kiểm tra tính hợp lệ cơ bản
func normalizeBatchMoveParams(params BatchMoveParams) (string, string, string, error) {
	if len(params.Items) == 0 {
		return "", "", "", errors.New("items list is empty")
	}

	srcDrive := strings.TrimSpace(params.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}

	destDrive := strings.TrimSpace(params.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	destFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(params.DestRelFolder)))
	if destFolder == "." || destFolder == "/" {
		destFolder = ""
	}

	return srcDrive, destDrive, destFolder, nil
}

// detectBatchItemType xác định kiểu mục (folder/video/picture) nếu chưa được chỉ định sẵn
func detectBatchItemType(srcRoot, cleanRelPath, providedType string) string {
	norm := strings.ToLower(strings.TrimSpace(providedType))
	if norm != "" {
		return norm
	}

	fullPath := filepath.Join(srcRoot, cleanRelPath)
	if fi, err := os.Stat(fullPath); err == nil && !fi.IsDir() {
		ext := strings.ToLower(filepath.Ext(cleanRelPath))
		switch ext {
		case ".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v":
			return "video"
		default:
			return "picture"
		}
	}
	return "folder"
}

// executeSingleBatchMove thực thi di chuyển cho 1 mục đơn lẻ theo loại
func executeSingleBatchMove(item BatchMoveItem, srcDrive, destDrive, destFolder, resolution, taskID, srcRoot string) BatchMoveItemResult {
	cleanRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(item.Path)))
	if cleanRelPath == "." || cleanRelPath == "/" || cleanRelPath == "" {
		return BatchMoveItemResult{
			Path:  item.Path,
			Type:  item.Type,
			Moved: false,
			Error: "cannot move root path",
		}
	}

	itemType := detectBatchItemType(srcRoot, cleanRelPath, item.Type)

	switch itemType {
	case "folder":
		res, err := ExecuteMoveFolder(FolderMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    cleanRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			return BatchMoveItemResult{Path: cleanRelPath, Type: "folder", Moved: false, Error: err.Error()}
		}
		if res != nil && res.Conflict {
			return BatchMoveItemResult{
				Path:         cleanRelPath,
				Type:         "folder",
				Moved:        false,
				Conflict:     true,
				ConflictItem: res.ConflictItem,
			}
		}
		newPath := ""
		if res != nil {
			newPath = res.NewPath
		}
		return BatchMoveItemResult{Path: cleanRelPath, Type: "folder", Moved: true, NewPath: newPath}

	case "video":
		res, err := ExecuteMoveVideo(VideoMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    cleanRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			return BatchMoveItemResult{Path: cleanRelPath, Type: "video", Moved: false, Error: err.Error()}
		}
		if res != nil && res.Conflict {
			return BatchMoveItemResult{
				Path:         cleanRelPath,
				Type:         "video",
				Moved:        false,
				Conflict:     true,
				ConflictItem: res.ConflictItem,
			}
		}
		newPath := ""
		if res != nil {
			newPath = res.NewPath
		}
		return BatchMoveItemResult{Path: cleanRelPath, Type: "video", Moved: true, NewPath: newPath}

	default: // picture, photo, file
		res, err := ExecuteMovePhoto(PhotoMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    cleanRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			return BatchMoveItemResult{Path: cleanRelPath, Type: "picture", Moved: false, Error: err.Error()}
		}
		if res != nil && res.Conflict {
			return BatchMoveItemResult{
				Path:         cleanRelPath,
				Type:         "picture",
				Moved:        false,
				Conflict:     true,
				ConflictItem: res.ConflictItem,
			}
		}
		newPath := ""
		if res != nil {
			newPath = res.NewPath
		}
		return BatchMoveItemResult{Path: cleanRelPath, Type: "picture", Moved: true, NewPath: newPath}
	}
}

// ExecuteMoveBatch điều phối phiên di chuyển nhiều mục
func ExecuteMoveBatch(params BatchMoveParams) (out *BatchMoveOutput, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("panic in ExecuteMoveBatch: %v", r)
		}
	}()

	srcDrive, destDrive, destFolder, valErr := normalizeBatchMoveParams(params)
	if valErr != nil {
		return nil, valErr
	}

	srcRoot := configs.ResolveDriveRoot(srcDrive)
	results := make([]BatchMoveItemResult, 0, len(params.Items))
	movedCount := 0
	failedCount := 0
	hasConflict := false
	conflictItemName := ""

	for _, item := range params.Items {
		itemRes := executeSingleBatchMove(item, srcDrive, destDrive, destFolder, params.Resolution, params.TaskID, srcRoot)
		results = append(results, itemRes)

		if itemRes.Conflict {
			hasConflict = true
			conflictItemName = itemRes.ConflictItem
			break
		}

		if itemRes.Moved {
			movedCount++
		} else {
			failedCount++
		}
	}

	return &BatchMoveOutput{
		SrcDrive:     srcDrive,
		DestDrive:    destDrive,
		DestFolder:   destFolder,
		TotalItems:   len(params.Items),
		MovedItems:   movedCount,
		FailedItems:  failedCount,
		Conflict:     hasConflict,
		ConflictItem: conflictItemName,
		Results:      results,
	}, nil
}
