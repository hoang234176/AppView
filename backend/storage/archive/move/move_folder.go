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

// FolderMoveParams chứa tham số đầu vào cho tác vụ di chuyển thư mục
type FolderMoveParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

var (
	ErrCircularMove = errors.New("cannot move a folder into itself or its subfolder")
	ErrSameLocation = errors.New("source and destination are the same")
)

// FolderMoveOutput chứa kết quả di chuyển thư mục
type FolderMoveOutput struct {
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

// ExecuteMoveFolder thực hiện di chuyển thư mục, kiểm tra vòng lặp, kiểm tra xung đột và bắn sự kiện
func ExecuteMoveFolder(params FolderMoveParams) (*FolderMoveOutput, error) {
	srcRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(params.SrcRelPath)))
	if srcRelPath == "." || srcRelPath == "/" || srcRelPath == "" {
		return nil, errors.New("cannot move root drive directory")
	}

	srcDrive := strings.TrimSpace(params.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive := strings.TrimSpace(params.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	destRelFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(params.DestRelFolder)))
	if destRelFolder == "." || destRelFolder == "/" {
		destRelFolder = ""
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

	fullSrc := filepath.Join(srcRoot, srcRelPath)
	info, err := os.Stat(fullSrc)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("source path is not a folder: %s", srcRelPath)
	}

	srcParent := filepath.ToSlash(filepath.Dir(srcRelPath))
	if srcParent == "." {
		srcParent = ""
	}

	// Ngăn chặn di chuyển thư mục lồng nhau vào chính nó hoặc thư mục con của nó
	if strings.EqualFold(srcDrive, destDrive) {
		cleanSrcSlash := strings.Trim(srcRelPath, "/")
		cleanDestSlash := strings.Trim(destRelFolder, "/")
		if cleanDestSlash == cleanSrcSlash || strings.HasPrefix(cleanDestSlash, cleanSrcSlash+"/") {
			return nil, ErrCircularMove
		}
	}

	// Ngăn chặn di chuyển đến cùng một vị trí cha
	if strings.EqualFold(srcDrive, destDrive) && strings.EqualFold(srcParent, destRelFolder) {
		return nil, ErrSameLocation
	}

	folderName := filepath.Base(srcRelPath)
	destFolder := filepath.Join(destRoot, destRelFolder)
	destFull := filepath.Join(destFolder, folderName)

	// Kiểm tra nếu thư mục đích đã tồn tại
	if _, statErr := os.Stat(destFull); statErr == nil {
		if params.Resolution == "" {
			return &FolderMoveOutput{
				SrcDrive:     srcDrive,
				SrcPath:      srcRelPath,
				DestDrive:    destDrive,
				DestPath:     destRelFolder,
				Conflict:     true,
				ConflictItem: folderName,
			}, nil
		}
		if params.Resolution == "skip" {
			return &FolderMoveOutput{
				SrcDrive:  srcDrive,
				SrcPath:   srcRelPath,
				DestDrive: destDrive,
				DestPath:  destRelFolder,
				Moved:     false,
			}, nil
		}
	}

	batchItem := utils.BatchItem{
		Type:       "folder",
		Path:       srcRelPath,
		Resolution: params.Resolution,
	}

	isSameDrive := strings.EqualFold(srcDrive, destDrive)
	var moveErr error
	if isSameDrive {
		moveErr = utils.ExecuteBatchSameDrive(srcRoot, []utils.BatchItem{batchItem}, destRelFolder, "move", nil)
	} else {
		moveErr = utils.ExecuteBatchCrossDrive(srcRoot, destRoot, []utils.BatchItem{batchItem}, destRelFolder, "move", nil)
	}

	if moveErr != nil {
		return nil, moveErr
	}

	finalName := folderName
	if params.Resolution == "keep_both" {
		candidate := utils.GetAvailableKeepBothPath(destFolder, folderName)
		finalName = filepath.Base(candidate)
	}
	newRelPath := filepath.ToSlash(filepath.Join(destRelFolder, finalName))

	_ = events.Publish(events.FilesystemEvent{
		Type:          "folder_moved",
		Drive:         destDriveCanonical,
		Path:          newRelPath,
		OldPath:       srcRelPath,
		NewPath:       newRelPath,
		OldParentPath: srcParent,
		NewParentPath: destRelFolder,
		ParentPath:    destRelFolder,
	})
	if !isSameDrive {
		_ = events.Publish(events.FilesystemEvent{
			Type:          "folder_deleted",
			Drive:         srcDriveCanonical,
			Path:          srcRelPath,
			ParentPath:    srcParent,
			OldParentPath: srcParent,
		})
	}

	return &FolderMoveOutput{
		SrcDrive:  srcDrive,
		SrcPath:   srcRelPath,
		DestDrive: destDrive,
		DestPath:  destRelFolder,
		NewPath:   newRelPath,
		NewName:   finalName,
		Moved:     true,
	}, nil
}
