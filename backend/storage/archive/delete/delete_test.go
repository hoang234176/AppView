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

func TestExecuteDeleteBatch(t *testing.T) {
	tempDir := t.TempDir()
	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	// 1. Empty items rejected
	_, err := ExecuteDeleteBatch(BatchDeleteParams{
		Drive: "HDD",
		Items: []BatchDeleteItem{},
	})
	if err == nil {
		t.Fatalf("expected error for empty items batch, got nil")
	}

	// 2. Setup mixed items: 1 folder, 1 photo, 1 video
	_ = os.MkdirAll(filepath.Join(tempDir, "batch_folder"), 0755)
	photoPath := filepath.Join(tempDir, "batch_photo.jpg")
	videoPath := filepath.Join(tempDir, "batch_video.mp4")
	_ = os.WriteFile(photoPath, []byte("photo-bytes"), 0644)
	_ = os.WriteFile(videoPath, []byte("video-bytes"), 0644)

	items := []BatchDeleteItem{
		{Path: "batch_folder", Type: "folder"},
		{Path: "batch_photo.jpg", Type: "picture"},
		{Path: "batch_video.mp4", Type: "video"},
		{Path: "/", Type: "folder"}, // invalid root path should fail gracefully
	}

	out, err := ExecuteDeleteBatch(BatchDeleteParams{
		Drive: "HDD",
		Items: items,
	})
	if err != nil {
		t.Fatalf("unexpected error executing batch delete: %v", err)
	}

	if out.TotalItems != 4 {
		t.Fatalf("expected 4 total items, got %d", out.TotalItems)
	}
	if out.DeletedItems != 3 {
		t.Fatalf("expected 3 deleted items, got %d", out.DeletedItems)
	}
	if out.FailedItems != 1 {
		t.Fatalf("expected 1 failed item, got %d", out.FailedItems)
	}

	// Verify filesystem removal
	if _, err := os.Stat(filepath.Join(tempDir, "batch_folder")); !os.IsNotExist(err) {
		t.Fatalf("expected batch_folder to be removed")
	}
	if _, err := os.Stat(photoPath); !os.IsNotExist(err) {
		t.Fatalf("expected batch_photo.jpg to be removed")
	}
	if _, err := os.Stat(videoPath); !os.IsNotExist(err) {
		t.Fatalf("expected batch_video.mp4 to be removed")
	}
}
