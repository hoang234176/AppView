package deleteop

import (
	"errors"
	"os"
	"path/filepath"
	"strings"

	"backend/configs"
	"backend/events"
	"backend/utils"
)

// PhotoDeleteParams chứa tham số đầu vào cho tác vụ xóa ảnh
type PhotoDeleteParams struct {
	Drive string
	Path  string
}

// PhotoDeleteOutput chứa kết quả xóa ảnh
type PhotoDeleteOutput struct {
	Drive   string `json:"drive"`
	Path    string `json:"path"`
	Deleted bool   `json:"deleted"`
}

func publishItemDeletedEvent(drive, targetRelPath string) {
	parentFolder := filepath.ToSlash(filepath.Dir(targetRelPath))
	if parentFolder == "." || parentFolder == "/" {
		parentFolder = ""
	}

	_ = events.Publish(events.FilesystemEvent{
		Type:       "items_deleted",
		Drive:      drive,
		Path:       targetRelPath,
		Paths:      []string{targetRelPath},
		ParentPath: parentFolder,
	})
}

func executeDeleteSingleMediaFile(driveName, relPath, mediaType string) (*PhotoDeleteOutput, error) {
	_ = mediaType
	targetRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(relPath)))
	if targetRelPath == "." || targetRelPath == "/" || targetRelPath == "" {
		return nil, errors.New("cannot delete root path")
	}

	targetDrive := strings.TrimSpace(driveName)
	if targetDrive == "" {
		targetDrive = "HDD"
	}
	rootPath := configs.ResolveDriveRoot(targetDrive)

	fullPath := filepath.Join(rootPath, targetRelPath)
	fi, err := os.Stat(fullPath)
	if err != nil {
		return nil, err
	}
	if fi.IsDir() {
		return nil, errors.New("specified path is a folder, not a file")
	}

	err = utils.DeleteFile(rootPath, targetRelPath)
	if err != nil {
		return nil, err
	}

	publishItemDeletedEvent(targetDrive, targetRelPath)

	return &PhotoDeleteOutput{
		Drive:   targetDrive,
		Path:    targetRelPath,
		Deleted: true,
	}, nil
}

// ExecuteDeletePhoto thực hiện xóa tệp ảnh, xóa metadata và dọn dẹp cache thumbnail
func ExecuteDeletePhoto(params PhotoDeleteParams) (*PhotoDeleteOutput, error) {
	return executeDeleteSingleMediaFile(params.Drive, params.Path, "picture")
}
