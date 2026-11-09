package copyop

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"backend/configs"
	"backend/events"
	"backend/metadata"
)

// FolderCopyParams chứa toàn bộ tham số đầu vào cho tác vụ sao chép thư mục
type FolderCopyParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string // Rỗng (""): Kiểm tra trùng tên; "merge": Ghi đè hợp nhất; "replace": Thay thế toàn bộ; "keep_both": Giữ cả hai
	TaskID        string
}

// FolderCopyOutput chứa kết quả trả về sau khi kiểm tra hoặc thực hiện sao chép
type FolderCopyOutput struct {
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

// DetectFolderConflict kiểm tra sự tồn tại của thư mục đích và tính toán tên thay thế
func DetectFolderConflict(destFolder, folderName string, isSameFolder bool) (hasConflict bool, availableName string) {
	safeName := strings.TrimSpace(folderName)
	if safeName == "" {
		safeName = "Untitled"
	}

	target := filepath.Join(destFolder, safeName)

	// Khác thư mục và chưa tồn tại -> không xung đột, giữ nguyên tên
	if !isSameFolder {
		if _, err := os.Stat(target); os.IsNotExist(err) {
			return false, safeName
		}
	}

	// Dán cùng thư mục (duplicate) hoặc khác thư mục nhưng đã tồn tại (keep_both) -> thống nhất tên {safeName} (x)
	for i := 1; i <= 1000; i++ {
		cand := filepath.Join(destFolder, fmt.Sprintf("%s (%d)", safeName, i))
		if _, err := os.Stat(cand); os.IsNotExist(err) {
			return true, fmt.Sprintf("%s (%d)", safeName, i)
		}
	}

	return true, fmt.Sprintf("%s (1)", safeName)
}

// ExecuteCopyFolder thực hiện toàn bộ quy trình kiểm tra trùng tên và sao chép thư mục
func ExecuteCopyFolder(params FolderCopyParams) (*FolderCopyOutput, error) {
	srcDrive := strings.TrimSpace(params.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive := strings.TrimSpace(params.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	srcRelPath := filepath.Clean(params.SrcRelPath)
	destRelFolder := filepath.Clean(params.DestRelFolder)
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
	if !info.IsDir() {
		return nil, fmt.Errorf("SOURCE_NOT_DIR: source path is not a directory")
	}

	// Ngăn chặn sao chép một thư mục vào chính nó hoặc thư mục con của nó
	if strings.EqualFold(srcDrive, destDrive) {
		cleanSrcSlash := strings.Trim(srcRelPath, "/")
		cleanDestSlash := strings.Trim(destRelFolder, "/")
		if cleanDestSlash == cleanSrcSlash || strings.HasPrefix(cleanDestSlash, cleanSrcSlash+"/") {
			return nil, fmt.Errorf("CIRCULAR_COPY: cannot copy a folder into itself or its subfolder")
		}
	}

	folderName := filepath.Base(srcRelPath)
	destFolder := filepath.Join(destRoot, destRelFolder)

	// Kiểm tra xem có dán vào cùng thư mục cha không
	cleanSrcSlash := strings.Trim(srcRelPath, "/")
	srcParent := ""
	if strings.Contains(cleanSrcSlash, "/") {
		srcParent = cleanSrcSlash[:strings.LastIndex(cleanSrcSlash, "/")]
	}
	isSameFolder := strings.EqualFold(srcDrive, destDrive) && strings.EqualFold(srcParent, strings.Trim(destRelFolder, "/"))

	resolution := strings.ToLower(strings.TrimSpace(params.Resolution))

	// Báo lỗi sớm: Tuyệt đối không cho phép replace hoặc merge thư mục với chính nó khi dán vào cùng vị trí cha
	if isSameFolder {
		if resolution == "replace" {
			return nil, fmt.Errorf("CANNOT_REPLACE_SELF: cannot replace folder '%s' with itself in the same location", folderName)
		}
		if resolution == "merge" {
			return nil, fmt.Errorf("CANNOT_MERGE_SELF: cannot merge folder '%s' with itself in the same location", folderName)
		}
	}

	// Bước 1: Phát hiện trùng tên
	hasConflict, availableName := DetectFolderConflict(destFolder, folderName, isSameFolder)

	// Nếu trùng tên và chưa có resolution -> phản hồi ngay lập tức để Frontend mở Modal
	if hasConflict && resolution == "" {
		return &FolderCopyOutput{
			SrcDrive:     srcDrive,
			SrcPath:      srcRelPath,
			DestDrive:    destDrive,
			DestPath:     destRelFolder,
			Conflict:     true,
			ConflictItem: folderName,
			Copied:       false,
		}, nil
	}

	// Xác định tên đích thực tế dựa theo Resolution
	targetFolderName := folderName
	if isSameFolder || resolution == "keep_both" {
		targetFolderName = availableName
	}

	targetDestPath := filepath.Join(destFolder, targetFolderName)
	newRelPath := filepath.ToSlash(filepath.Join(destRelFolder, targetFolderName))

	// Tính tổng dung lượng cần sao chép
	totalBytes := calculateDirTotalBytes(fullSrc)
	if totalBytes <= 0 {
		totalBytes = 1
	}

	jobID := strings.TrimSpace(params.TaskID)
	if jobID == "" {
		jobID = fmt.Sprintf("copy-folder-%d", time.Now().UnixNano())
	}
	var lastReportTime time.Time
	var lastPercent int = -1

	// Hàm phát tiến trình qua WebSocket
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
				SourceName:  folderName,
				TargetName:  targetFolderName,
				ItemType:    "folder",
				Status:      status,
				Percent:     percent,
				TotalBytes:  totalBytes,
				CopiedBytes: copiedBytes,
				CurrentFile: currentFile,
				Message:     fmt.Sprintf("Copying %s (%d%%)", targetFolderName, percent),
				UpdatedAt:   now,
			})
		}
	}

	// 1. Giai đoạn tức thì: Khởi tạo vỏ thư mục đích & phát tiến trình 0%
	publishProgress(0, folderName, "running")

	var copiedAccumulator int64

	// 2. Thực thi sao chép theo Resolution
	var copyErr error
	switch resolution {
	case "replace":
		// Xóa metadata cũ của thư mục đích bị thay thế trước khi xóa tệp
		destDriveObj := configs.FindDriveForPath(destRoot)
		if destDriveObj.ID != "" {
			_ = metadata.DeleteFolderMetadata(destDriveObj.ID, newRelPath)
		}
		_ = os.RemoveAll(targetDestPath)
		if err := os.MkdirAll(targetDestPath, 0755); err != nil {
			copyErr = fmt.Errorf("failed to recreate destination folder: %w", err)
			break
		}
		copyErr = copyDirectoryFull(fullSrc, targetDestPath, func(copied int64, curFile string) {
			publishProgress(copied, curFile, "running")
		}, &copiedAccumulator)

	case "merge":
		// Ghi đè hợp nhất: chỉ chép các tệp mới hoặc khác biệt, giữ lại tệp không trùng
		if err := os.MkdirAll(targetDestPath, 0755); err != nil {
			copyErr = fmt.Errorf("failed to create destination folder: %w", err)
			break
		}
		copyErr = mergeDirectoryContents(fullSrc, targetDestPath, func(copied int64, curFile string) {
			publishProgress(copied, curFile, "running")
		}, &copiedAccumulator)

	default:
		// Sao chép thông thường / keep_both
		if err := os.MkdirAll(targetDestPath, 0755); err != nil {
			copyErr = fmt.Errorf("failed to create destination folder: %w", err)
			break
		}
		copyErr = copyDirectoryFull(fullSrc, targetDestPath, func(copied int64, curFile string) {
			publishProgress(copied, curFile, "running")
		}, &copiedAccumulator)
	}

	if copyErr != nil {
		publishProgress(copiedAccumulator, folderName, "failed")
		return nil, copyErr
	}

	// 3. Hoàn tất 100%
	publishProgress(totalBytes, folderName, "completed")

	// Xóa cache metadata của thư mục đích
	destDriveObj := configs.FindDriveForPath(destRoot)
	if destDriveObj.ID != "" {
		_ = metadata.InvalidateFolderMeta(destDriveObj.ID, destRelFolder)
	}

	// Phát sự kiện hệ thống báo thư mục đã tạo thành công
	_ = events.Publish(events.FilesystemEvent{
		Type:       "folder_created",
		Drive:      destDrive,
		Path:       newRelPath,
		ParentPath: destRelFolder,
	})

	return &FolderCopyOutput{
		SrcDrive:  srcDrive,
		SrcPath:   srcRelPath,
		DestDrive: destDrive,
		DestPath:  destRelFolder,
		NewPath:   newRelPath,
		NewName:   targetFolderName,
		Copied:    true,
	}, nil
}

// copyDirectoryFull sao chép toàn bộ cây thư mục từ src sang dest
func copyDirectoryFull(srcDir, destDir string, onProgress func(int64, string), copiedAcc *int64) error {
	return filepath.Walk(srcDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		rel, err := filepath.Rel(srcDir, path)
		if err != nil {
			return err
		}

		targetPath := filepath.Join(destDir, rel)
		if info.IsDir() {
			return os.MkdirAll(targetPath, 0755)
		}

		return copySingleFile(path, targetPath, onProgress, copiedAcc)
	})
}

// mergeDirectoryContents hợp nhất nội dung: chỉ chép file mới hoặc file có size/modtime khác
func mergeDirectoryContents(srcDir, destDir string, onProgress func(int64, string), copiedAcc *int64) error {
	return filepath.Walk(srcDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		rel, err := filepath.Rel(srcDir, path)
		if err != nil {
			return err
		}

		targetPath := filepath.Join(destDir, rel)
		if info.IsDir() {
			return os.MkdirAll(targetPath, 0755)
		}

		// Kiểm tra xem file ở đích đã tồn tại chưa
		if destInfo, err := os.Stat(targetPath); err == nil {
			// File đã tồn tại: nếu cùng kích thước và thời gian sửa đổi thì bỏ qua
			if destInfo.Size() == info.Size() && destInfo.ModTime().Equal(info.ModTime()) {
				if copiedAcc != nil {
					*copiedAcc += info.Size()
					if onProgress != nil {
						onProgress(*copiedAcc, filepath.Base(path))
					}
				}
				return nil
			}
		}

		// File chưa tồn tại hoặc có sự khác biệt: tiến hành chép / ghi đè
		return copySingleFile(path, targetPath, onProgress, copiedAcc)
	})
}

// copySingleFile sao chép 1 tệp tin với buffer 128KB và cập nhật tiến trình
func copySingleFile(srcFull, destFull string, onProgress func(int64, string), copiedAcc *int64) error {
	destDir := filepath.Dir(destFull)
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return fmt.Errorf("cannot create target dir %s: %w", destDir, err)
	}

	srcFile, err := os.Open(srcFull)
	if err != nil {
		return fmt.Errorf("cannot open source file %s: %w", srcFull, err)
	}
	defer srcFile.Close()

	destFileName := filepath.Base(destFull)
	tempDestFull := filepath.Join(destDir, fmt.Sprintf(".tmp_copy_%d_%s", time.Now().UnixNano(), destFileName))

	destFile, err := os.Create(tempDestFull)
	if err != nil {
		return fmt.Errorf("cannot create temp file %s: %w", tempDestFull, err)
	}

	buf := make([]byte, 128*1024)
	fileName := filepath.Base(srcFull)

	writeErr := func() error {
		defer destFile.Close()
		for {
			nr, rerr := srcFile.Read(buf)
			if nr > 0 {
				nw, werr := destFile.Write(buf[0:nr])
				if nw > 0 {
					if copiedAcc != nil {
						*copiedAcc += int64(nw)
						if onProgress != nil {
							onProgress(*copiedAcc, fileName)
						}
					}
				}
				if werr != nil {
					return fmt.Errorf("error writing to %s: %w", tempDestFull, werr)
				}
				if nr != nw {
					return io.ErrShortWrite
				}
			}
			if rerr != nil {
				if rerr == io.EOF {
					break
				}
				return fmt.Errorf("error reading %s: %w", srcFull, rerr)
			}
		}
		_ = destFile.Sync()
		return nil
	}()

	if writeErr != nil {
		_ = os.Remove(tempDestFull)
		return writeErr
	}

	// Đổi tên file tạm thành file đích chính thức
	if err := os.Rename(tempDestFull, destFull); err != nil {
		_ = os.Remove(tempDestFull)
		return fmt.Errorf("cannot finalize destination file %s: %w", destFull, err)
	}

	// Giữ nguyên thời gian sửa đổi (ModTime)
	if srcInfo, err := srcFile.Stat(); err == nil {
		_ = os.Chtimes(destFull, srcInfo.ModTime(), srcInfo.ModTime())
	}

	return nil
}

// calculateDirTotalBytes tính tổng số bytes trong thư mục
func calculateDirTotalBytes(dirPath string) int64 {
	var total int64
	_ = filepath.Walk(dirPath, func(_ string, info os.FileInfo, err error) error {
		if err == nil && info != nil && !info.IsDir() {
			total += info.Size()
		}
		return nil
	})
	return total
}
