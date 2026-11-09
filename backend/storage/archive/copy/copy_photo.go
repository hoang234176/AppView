package copyop

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"backend/configs"
	"backend/events"
	"backend/metadata"
)

// PhotoCopyParams chứa tham số sao chép tệp ảnh
type PhotoCopyParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

// PhotoCopyOutput chứa kết quả sao chép ảnh
type PhotoCopyOutput struct {
	SrcDrive     string `json:"src_drive"`
	SrcPath      string `json:"src_path"`
	DestDrive    string `json:"dest_drive"`
	DestPath     string `json:"dest_path"`
	NewPath      string `json:"new_path,omitempty"`
	NewName      string `json:"new_name,omitempty"`
	Copied       bool   `json:"copied"`
	Conflict     bool   `json:"conflict,omitempty"`
	ConflictItem string `json:"conflict_item,omitempty"`
}

// DetectFileConflict kiểm tra sự tồn tại của tệp đích và tính toán tên thay thế theo chuẩn {Name} (x).ext
func DetectFileConflict(destFolder, fileName string, isSameFolder bool) (hasConflict bool, availableName string) {
	safeName := strings.TrimSpace(fileName)
	if safeName == "" {
		safeName = "Untitled"
	}

	target := filepath.Join(destFolder, safeName)

	if !isSameFolder {
		if _, err := os.Stat(target); os.IsNotExist(err) {
			return false, safeName
		}
	}

	ext := filepath.Ext(safeName)
	base := strings.TrimSuffix(safeName, ext)

	for i := 1; i <= 1000; i++ {
		candName := fmt.Sprintf("%s (%d)%s", base, i, ext)
		cand := filepath.Join(destFolder, candName)
		if _, err := os.Stat(cand); os.IsNotExist(err) {
			return true, candName
		}
	}

	return true, fmt.Sprintf("%s (1)%s", base, ext)
}

// executeCopySingleMediaFile thực hiện logic chung cho sao chép tệp đơn (ảnh hoặc video)
func executeCopySingleMediaFile(
	srcDrive, srcRelPath, destDrive, destRelFolder, resolution, taskID, itemType string,
) (*PhotoCopyOutput, error) {
	srcDrive = strings.TrimSpace(srcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive = strings.TrimSpace(destDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	srcRelPath = filepath.Clean(srcRelPath)
	destRelFolder = filepath.Clean(destRelFolder)
	if destRelFolder == "." || destRelFolder == "/" {
		destRelFolder = ""
	}

	srcRoot := configs.ResolveDriveRoot(srcDrive)
	destRoot := configs.ResolveDriveRoot(destDrive)

	fullSrc := filepath.Join(srcRoot, srcRelPath)
	info, err := os.Stat(fullSrc)
	if err != nil {
		return nil, fmt.Errorf("SOURCE_NOT_FOUND: %w", err)
	}
	if info.IsDir() {
		return nil, fmt.Errorf("SOURCE_IS_DIR: expected file, got directory")
	}

	cleanSrcSlash := strings.Trim(srcRelPath, "/")
	srcParent := ""
	if strings.Contains(cleanSrcSlash, "/") {
		srcParent = cleanSrcSlash[:strings.LastIndex(cleanSrcSlash, "/")]
	}
	isSameFolder := strings.EqualFold(srcDrive, destDrive) && strings.EqualFold(srcParent, strings.Trim(destRelFolder, "/"))

	fileName := filepath.Base(srcRelPath)
	destFolder := filepath.Join(destRoot, destRelFolder)

	res := strings.ToLower(strings.TrimSpace(resolution))

	// Ngăn chặn replace tệp với chính nó khi dán vào cùng vị trí
	if isSameFolder && (res == "replace" || res == "overwrite") {
		return nil, fmt.Errorf("CANNOT_REPLACE_SELF: cannot replace file '%s' with itself in the same location", fileName)
	}

	// Kiểm tra xung đột trùng tên
	hasConflict, availableName := DetectFileConflict(destFolder, fileName, isSameFolder)

	// Nếu trùng tên và chưa có resolution -> phản hồi Conflict để Frontend mở ConflictModal
	if hasConflict && res == "" {
		return &PhotoCopyOutput{
			SrcDrive:     srcDrive,
			SrcPath:      srcRelPath,
			DestDrive:    destDrive,
			DestPath:     destRelFolder,
			Conflict:     true,
			ConflictItem: fileName,
			Copied:       false,
		}, nil
	}

	// Xác định tên file đích thực tế
	targetFileName := fileName
	if isSameFolder || res == "keep_both" {
		targetFileName = availableName
	}

	targetDestPath := filepath.Join(destFolder, targetFileName)
	newRelPath := filepath.ToSlash(filepath.Join(destRelFolder, targetFileName))

	totalBytes := info.Size()
	if totalBytes <= 0 {
		totalBytes = 1
	}

	jobID := strings.TrimSpace(taskID)
	if jobID == "" {
		jobID = fmt.Sprintf("copy-%s-%d", itemType, time.Now().UnixNano())
	}
	var lastReportTime time.Time
	var lastPercent int = -1

	publishProgress := func(copiedBytes int64, currentFile string, status string) {
		now := time.Now()
		percent := int((float64(copiedBytes) / float64(totalBytes)) * 100)
		if percent > 100 {
			percent = 100
		}
		if percent < 0 {
			percent = 0
		}

		shouldSend := (percent != lastPercent && (now.Sub(lastReportTime) >= 50*time.Millisecond || percent == 100 || percent == 0)) || status != "running"
		if shouldSend {
			lastReportTime = now
			lastPercent = percent
			_ = events.PublishBatchProgress(events.BatchJobProgressEvent{
				ID:          jobID,
				Action:      "copy",
				SrcDrive:    srcDrive,
				DestDrive:   destDrive,
				DestFolder:  destRelFolder,
				SourceName:  fileName,
				TargetName:  targetFileName,
				ItemType:    itemType,
				Status:      status,
				Percent:     percent,
				TotalBytes:  totalBytes,
				CopiedBytes: copiedBytes,
				CurrentFile: currentFile,
				Message:     fmt.Sprintf("Copying %s (%d%%)", targetFileName, percent),
				UpdatedAt:   now,
			})
		}
	}

	// Phát tiến trình khởi đầu 0%
	publishProgress(0, fileName, "running")

	// Nếu resolution là replace/overwrite: xóa file cũ tại đích trước
	if res == "replace" || res == "overwrite" {
		_ = os.Remove(targetDestPath)
	}

	var copiedAcc int64
	copyErr := copySingleFile(fullSrc, targetDestPath, func(copied int64, curFile string) {
		publishProgress(copied, curFile, "running")
	}, &copiedAcc)

	if copyErr != nil {
		publishProgress(copiedAcc, fileName, "failed")
		return nil, copyErr
	}

	// Phát tiến trình hoàn tất 100%
	publishProgress(totalBytes, fileName, "completed")

	// Xóa cache metadata của thư mục đích
	destDriveObj := configs.FindDriveForPath(destRoot)
	if destDriveObj.ID != "" {
		_ = metadata.InvalidateFolderMeta(destDriveObj.ID, destRelFolder)
	}

	destDriveCanonical := destDriveObj.ID
	if destDriveCanonical == "" {
		destDriveCanonical = destDrive
	}

	// Phát sự kiện hệ thống báo tệp đã tạo thành công
	_ = events.Publish(events.FilesystemEvent{
		Type:          "items_created",
		Drive:         destDriveCanonical,
		Path:          destRelFolder,
		Paths:         []string{newRelPath},
		ParentPath:    destRelFolder,
		NewParentPath: destRelFolder,
	})

	return &PhotoCopyOutput{
		SrcDrive:  srcDrive,
		SrcPath:   srcRelPath,
		DestDrive: destDrive,
		DestPath:  destRelFolder,
		NewPath:   newRelPath,
		NewName:   targetFileName,
		Copied:    true,
	}, nil
}

// ExecuteCopyPhoto thực hiện toàn bộ quy trình kiểm tra trùng tên và sao chép ảnh
func ExecuteCopyPhoto(params PhotoCopyParams) (*PhotoCopyOutput, error) {
	return executeCopySingleMediaFile(
		params.SrcDrive,
		params.SrcRelPath,
		params.DestDrive,
		params.DestRelFolder,
		params.Resolution,
		params.TaskID,
		"picture",
	)
}
