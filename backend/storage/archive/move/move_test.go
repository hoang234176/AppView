package moveop

import (
	"os"
	"path/filepath"
	"testing"

	"backend/configs"
)

func TestExecuteMoveFolder(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	srcFolder := filepath.Join(tempDir, "FolderA")
	destFolder := filepath.Join(tempDir, "FolderB")
	_ = os.Mkdir(srcFolder, 0755)
	_ = os.Mkdir(destFolder, 0755)
	_ = os.WriteFile(filepath.Join(srcFolder, "file.txt"), []byte("data"), 0644)

	// 1. Move root rejected
	_, err := ExecuteMoveFolder(FolderMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "/",
		DestDrive:     "HDD",
		DestRelFolder: "FolderB",
	})
	if err == nil {
		t.Fatalf("expected error moving root, got nil")
	}

	// 2. Circular move rejected
	_, err = ExecuteMoveFolder(FolderMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "FolderA",
		DestDrive:     "HDD",
		DestRelFolder: "FolderA/sub",
	})
	if err == nil {
		t.Fatalf("expected error for circular move, got nil")
	}

	// 3. Same location rejected
	_, err = ExecuteMoveFolder(FolderMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "FolderA",
		DestDrive:     "HDD",
		DestRelFolder: "",
	})
	if err == nil {
		t.Fatalf("expected error for same location move, got nil")
	}

	// 4. Move FolderA into FolderB
	res, err := ExecuteMoveFolder(FolderMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "FolderA",
		DestDrive:     "HDD",
		DestRelFolder: "FolderB",
	})
	if err != nil {
		t.Fatalf("unexpected error moving folder: %v", err)
	}
	if !res.Moved {
		t.Fatalf("expected moved=true, got %+v", res)
	}
	if _, statErr := os.Stat(filepath.Join(destFolder, "FolderA", "file.txt")); statErr != nil {
		t.Fatalf("expected file.txt to exist in new location: %v", statErr)
	}
}

func TestExecuteMovePhotoAndVideo(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	destDir := filepath.Join(tempDir, "Target")
	_ = os.Mkdir(destDir, 0755)

	photoSrc := filepath.Join(tempDir, "photo.jpg")
	videoSrc := filepath.Join(tempDir, "video.mp4")
	_ = os.WriteFile(photoSrc, []byte("photo-content"), 0644)
	_ = os.WriteFile(videoSrc, []byte("video-content"), 0644)

	// 1. Move photo
	photoRes, err := ExecuteMovePhoto(PhotoMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "photo.jpg",
		DestDrive:     "HDD",
		DestRelFolder: "Target",
	})
	if err != nil {
		t.Fatalf("unexpected error moving photo: %v", err)
	}
	if !photoRes.Moved {
		t.Fatalf("expected photo to be moved")
	}
	if _, statErr := os.Stat(filepath.Join(destDir, "photo.jpg")); statErr != nil {
		t.Fatalf("expected target photo to exist: %v", statErr)
	}
	if _, statErr := os.Stat(photoSrc); !os.IsNotExist(statErr) {
		t.Fatalf("expected source photo to be deleted")
	}

	// 2. Move video
	videoRes, err := ExecuteMoveVideo(VideoMoveParams{
		SrcDrive:      "HDD",
		SrcRelPath:    "video.mp4",
		DestDrive:     "HDD",
		DestRelFolder: "Target",
	})
	if err != nil {
		t.Fatalf("unexpected error moving video: %v", err)
	}
	if !videoRes.Moved {
		t.Fatalf("expected video to be moved")
	}
	if _, statErr := os.Stat(filepath.Join(destDir, "video.mp4")); statErr != nil {
		t.Fatalf("expected target video to exist: %v", statErr)
	}
	if _, statErr := os.Stat(videoSrc); !os.IsNotExist(statErr) {
		t.Fatalf("expected source video to be deleted")
	}
}

func TestExecuteMoveBatch(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	targetDir := filepath.Join(tempDir, "BatchTarget")
	_ = os.Mkdir(targetDir, 0755)

	folderSrc := filepath.Join(tempDir, "BatchFolder")
	_ = os.Mkdir(folderSrc, 0755)
	_ = os.WriteFile(filepath.Join(folderSrc, "item.txt"), []byte("inner"), 0644)

	photoSrc := filepath.Join(tempDir, "img.jpg")
	videoSrc := filepath.Join(tempDir, "clip.mp4")
	_ = os.WriteFile(photoSrc, []byte("photo-data"), 0644)
	_ = os.WriteFile(videoSrc, []byte("video-data"), 0644)

	// 1. Empty items returns error
	_, err := ExecuteMoveBatch(BatchMoveParams{
		SrcDrive:      "HDD",
		DestDrive:     "HDD",
		DestRelFolder: "BatchTarget",
		Items:         []BatchMoveItem{},
	})
	if err == nil {
		t.Fatalf("expected error for empty items, got nil")
	}

	// 2. Batch move 3 items: folder, photo, video
	res, err := ExecuteMoveBatch(BatchMoveParams{
		SrcDrive:      "HDD",
		DestDrive:     "HDD",
		DestRelFolder: "BatchTarget",
		Items: []BatchMoveItem{
			{Path: "BatchFolder", Type: "folder"},
			{Path: "img.jpg", Type: "picture"},
			{Path: "clip.mp4", Type: "video"},
		},
	})
	if err != nil {
		t.Fatalf("unexpected error in ExecuteMoveBatch: %v", err)
	}

	if res.TotalItems != 3 || res.MovedItems != 3 || res.FailedItems != 0 {
		t.Fatalf("unexpected counts: total=%d, moved=%d, failed=%d", res.TotalItems, res.MovedItems, res.FailedItems)
	}

	// Verify target files exist
	if _, statErr := os.Stat(filepath.Join(targetDir, "BatchFolder", "item.txt")); statErr != nil {
		t.Fatalf("expected moved folder contents to exist: %v", statErr)
	}
	if _, statErr := os.Stat(filepath.Join(targetDir, "img.jpg")); statErr != nil {
		t.Fatalf("expected moved image to exist: %v", statErr)
	}
	if _, statErr := os.Stat(filepath.Join(targetDir, "clip.mp4")); statErr != nil {
		t.Fatalf("expected moved video to exist: %v", statErr)
	}

	// Verify source files no longer exist
	if _, statErr := os.Stat(folderSrc); !os.IsNotExist(statErr) {
		t.Fatalf("expected source folder to be moved away")
	}
	if _, statErr := os.Stat(photoSrc); !os.IsNotExist(statErr) {
		t.Fatalf("expected source image to be moved away")
	}
	if _, statErr := os.Stat(videoSrc); !os.IsNotExist(statErr) {
		t.Fatalf("expected source video to be moved away")
	}
}
