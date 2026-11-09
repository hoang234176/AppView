package moveop

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"backend/configs"
	"backend/events"
	"backend/utils"
)

// PhotoMoveParams chứa tham số đầu vào cho tác vụ di chuyển ảnh
type PhotoMoveParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

// PhotoMoveOutput chứa kết quả di chuyển ảnh
type PhotoMoveOutput struct {
	SrcDrive     string `json:"src_drive"`
	SrcPath      string `json:"src_path"`
	DestDrive    string `json:"dest_drive"`
	DestPath     string `json:"dest_path"`
	NewPath      string `json:"new_path,omitempty"`
	NewName      string `json:"new_name,omitempty"`
	Moved        bool   `json:"moved"`
	Conflict     bool   `json:"conflict,omitempty"`
	ConflictItem string `json:"conflict_item,omitempty"`
}

func executeMoveSingleMediaFile(srcDrive, srcRelPath, destDrive, destRelFolder, resolution, taskID, mediaType string) (*PhotoMoveOutput, error) {
	_ = taskID
	_ = mediaType

	cleanSrc := filepath.ToSlash(filepath.Clean(strings.TrimSpace(srcRelPath)))
	if cleanSrc == "." || cleanSrc == "/" || cleanSrc == "" {
		return nil, errors.New("cannot move root file path")
	}

	srcDrive = strings.TrimSpace(srcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive = strings.TrimSpace(destDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	cleanDestFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(destRelFolder)))
	if cleanDestFolder == "." || cleanDestFolder == "/" {
		cleanDestFolder = ""
	}

	srcRoot := configs.ResolveDriveRoot(srcDrive)
	destRoot := configs.ResolveDriveRoot(destDrive)
	srcDriveCanonical := configs.FindDriveForPath(srcRoot).ID
	destDriveCanonical := configs.FindDriveForPath(destRoot).ID
	if srcDriveCanonical == "" {
		srcDriveCanonical = srcDrive
	}
	if destDriveCanonical == "" {
		destDriveCanonical = destDrive
	}

	fullSrc := filepath.Join(srcRoot, cleanSrc)
	info, err := os.Stat(fullSrc)
	if err != nil {
		return nil, err
	}
	if info.IsDir() {
		return nil, fmt.Errorf("source path is a folder, not a file: %s", cleanSrc)
	}

	srcParent := filepath.ToSlash(filepath.Dir(cleanSrc))
	if srcParent == "." {
		srcParent = ""
	}

	// Ngăn chặn di chuyển đến cùng vị trí
	if strings.EqualFold(srcDrive, destDrive) && strings.EqualFold(srcParent, cleanDestFolder) {
		return nil, ErrSameLocation
	}

	fileName := filepath.Base(cleanSrc)
	destFolder := filepath.Join(destRoot, cleanDestFolder)
	destFull := filepath.Join(destFolder, fileName)

	// Kiểm tra xung đột nếu file đích đã tồn tại
	if _, statErr := os.Stat(destFull); statErr == nil {
		if resolution == "" {
			return &PhotoMoveOutput{
				SrcDrive:     srcDrive,
				SrcPath:      cleanSrc,
				DestDrive:    destDrive,
				DestPath:     cleanDestFolder,
				Conflict:     true,
				ConflictItem: fileName,
			}, nil
		}
		if resolution == "skip" {
			return &PhotoMoveOutput{
				SrcDrive:  srcDrive,
				SrcPath:   cleanSrc,
				DestDrive: destDrive,
				DestPath:  cleanDestFolder,
				Moved:     false,
			}, nil
		}
	}

	batchItem := utils.BatchItem{
		Type:       "file",
		Path:       cleanSrc,
		Resolution: resolution,
	}

	isSameDrive := strings.EqualFold(srcDrive, destDrive)
	var moveErr error
	if isSameDrive {
		moveErr = utils.ExecuteBatchSameDrive(srcRoot, []utils.BatchItem{batchItem}, cleanDestFolder, "move", nil)
	} else {
		moveErr = utils.ExecuteBatchCrossDrive(srcRoot, destRoot, []utils.BatchItem{batchItem}, cleanDestFolder, "move", nil)
	}

	if moveErr != nil {
		return nil, moveErr
	}

	finalName := fileName
	if resolution == "keep_both" {
		candidate := utils.GetAvailableKeepBothPath(destFolder, fileName)
		finalName = filepath.Base(candidate)
	}
	newRelPath := filepath.ToSlash(filepath.Join(cleanDestFolder, finalName))

	_ = events.Publish(events.FilesystemEvent{
		Type:          "items_moved",
		Drive:         destDriveCanonical,
		Paths:         []string{newRelPath},
		Path:          cleanDestFolder,
		NewPath:       cleanDestFolder,
		OldParentPath: srcParent,
		NewParentPath: cleanDestFolder,
		ParentPath:    cleanDestFolder,
	})
	if !isSameDrive {
		_ = events.Publish(events.FilesystemEvent{
			Type:          "items_deleted",
			Drive:         srcDriveCanonical,
			Paths:         []string{cleanSrc},
			Path:          srcParent,
			ParentPath:    srcParent,
			OldParentPath: srcParent,
		})
	}

	return &PhotoMoveOutput{
		SrcDrive:  srcDrive,
		SrcPath:   cleanSrc,
		DestDrive: destDrive,
		DestPath:  cleanDestFolder,
		NewPath:   newRelPath,
		NewName:   finalName,
		Moved:     true,
	}, nil
}

// ExecuteMovePhoto thực hiện di chuyển tệp ảnh
func ExecuteMovePhoto(params PhotoMoveParams) (*PhotoMoveOutput, error) {
	return executeMoveSingleMediaFile(
		params.SrcDrive,
		params.SrcRelPath,
		params.DestDrive,
		params.DestRelFolder,
		params.Resolution,
		params.TaskID,
		"picture",
	)
}
