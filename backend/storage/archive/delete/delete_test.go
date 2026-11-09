package deleteop

import (
	"os"
	"path/filepath"
	"testing"

	"backend/configs"
)

func TestExecuteDeleteFolder(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	_ = os.MkdirAll(filepath.Join(tempDir, "subfolder", "nested"), 0755)

	// 1. Delete root path rejected
	_, err := ExecuteDeleteFolder(FolderDeleteParams{Drive: "HDD", Path: "/"})
	if err == nil {
		t.Fatalf("expected error for root deletion, got nil")
	}

	// 2. Delete non-existent folder
	_, err = ExecuteDeleteFolder(FolderDeleteParams{Drive: "HDD", Path: "nonexistent"})
	if err == nil {
		t.Fatalf("expected error for non-existent folder, got nil")
	}

	// 3. Delete existing folder
	out, err := ExecuteDeleteFolder(FolderDeleteParams{Drive: "HDD", Path: "subfolder/nested"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !out.Deleted {
		t.Fatalf("expected Deleted to be true")
	}
	if _, statErr := os.Stat(filepath.Join(tempDir, "subfolder", "nested")); !os.IsNotExist(statErr) {
		t.Fatalf("expected subfolder/nested to be removed")
	}
}

func TestExecuteDeletePhotoAndVideo(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	_ = os.MkdirAll(filepath.Join(tempDir, "media"), 0755)

	photoPath := filepath.Join(tempDir, "media", "photo.jpg")
	videoPath := filepath.Join(tempDir, "media", "video.mp4")
	_ = os.WriteFile(photoPath, []byte("photo-data"), 0644)
	_ = os.WriteFile(videoPath, []byte("video-data"), 0644)

	// 1. Delete photo
	photoOut, err := ExecuteDeletePhoto(PhotoDeleteParams{Drive: "HDD", Path: "media/photo.jpg"})
	if err != nil {
		t.Fatalf("unexpected error deleting photo: %v", err)
	}
	if !photoOut.Deleted {
		t.Fatalf("expected photo to be deleted")
	}
	if _, statErr := os.Stat(photoPath); !os.IsNotExist(statErr) {
		t.Fatalf("expected photo file to be removed")
	}

	// 2. Delete video
	videoOut, err := ExecuteDeleteVideo(VideoDeleteParams{Drive: "HDD", Path: "media/video.mp4"})
	if err != nil {
		t.Fatalf("unexpected error deleting video: %v", err)
	}
	if !videoOut.Deleted {
		t.Fatalf("expected video to be deleted")
	}
	if _, statErr := os.Stat(videoPath); !os.IsNotExist(statErr) {
		t.Fatalf("expected video file to be removed")
	}
}
