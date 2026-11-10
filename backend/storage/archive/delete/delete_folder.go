package deleteop

import (
	"errors"
	"path/filepath"
	"strings"

	"backend/configs"
	"backend/events"
	"backend/utils"
)

// FolderDeleteParams chứa tham số đầu vào cho tác vụ xóa thư mục
type FolderDeleteParams struct {
	Drive string
	Path  string
}

// FolderDeleteOutput chứa kết quả xóa thư mục
type FolderDeleteOutput struct {
	Drive   string `json:"drive"`
	Path    string `json:"path"`
	Deleted bool   `json:"deleted"`
}

func publishFolderDeletedEvent(drive, targetRelPath string) {
	parentDir := filepath.ToSlash(filepath.Dir(targetRelPath))
	if parentDir == "." || parentDir == "/" {
		parentDir = ""
	}

	_ = events.Publish(events.FilesystemEvent{
		Type:       "folder_deleted",
		Drive:      drive,
		Path:       targetRelPath,
		OldPath:    targetRelPath,
		ParentPath: parentDir,
	})
}

// ExecuteDeleteFolder thực hiện xóa thư mục con, xóa metadata và dọn dẹp cache thumbnail
func ExecuteDeleteFolder(params FolderDeleteParams) (*FolderDeleteOutput, error) {
	targetRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(params.Path)))
	if targetRelPath == "." || targetRelPath == "/" || targetRelPath == "" {
		return nil, errors.New("cannot delete root drive folder")
	}

	targetDrive := strings.TrimSpace(params.Drive)
	if targetDrive == "" {
		targetDrive = "HDD"
	}
	rootPath := configs.ResolveDriveRoot(targetDrive)

	err := utils.DeleteSubFolder(rootPath, targetRelPath)
	if err != nil {
		return nil, err
	}

	publishFolderDeletedEvent(targetDrive, targetRelPath)

	return &FolderDeleteOutput{
		Drive:   targetDrive,
		Path:    targetRelPath,
		Deleted: true,
	}, nil
}
