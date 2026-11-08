package worker

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	pythonapi "backend/api/python"
	"backend/configs"
	"backend/media_download/facebook"
	"backend/media_download/instagram"
	"backend/media_download/x"
	"backend/media_download/youtube"
)

type fakeArchiveOperations struct {
	startErr          error
	startSnapshot     *pythonapi.ArchiveJobSnapshot
	started           bool
	retried           bool
	extractionRetried bool
	snapshots         map[string]pythonapi.ArchiveJobSnapshot
}

func (f *fakeArchiveOperations) Start(id, _, _, _, _ string) error {
	f.started = true
	if f.startErr == nil && f.startSnapshot != nil {
		if f.snapshots == nil {
			f.snapshots = make(map[string]pythonapi.ArchiveJobSnapshot)
		}
		snapshot := *f.startSnapshot
		snapshot.ID = id
		f.snapshots[id] = snapshot
	}
	return f.startErr
}

func (f *fakeArchiveOperations) Retry(_, _ string) error { f.retried = true; return f.startErr }
func (f *fakeArchiveOperations) RetryExtraction(_, _ string) error {
	f.extractionRetried = true
	return f.startErr
}
func (f *fakeArchiveOperations) Cancel(id string) bool {
	_, ok := f.snapshots[id]
	return ok
}

func (f *fakeArchiveOperations) Delete(id string) bool {
	delete(f.snapshots, id)
	return true
}

func (f *fakeArchiveOperations) Snapshot(id string) (pythonapi.ArchiveJobSnapshot, bool) {
	snapshot, ok := f.snapshots[id]
	return snapshot, ok
}

func (f *fakeArchiveOperations) Snapshots() []pythonapi.ArchiveJobSnapshot {
	result := make([]pythonapi.ArchiveJobSnapshot, 0, len(f.snapshots))
	for _, snapshot := range f.snapshots {
		result = append(result, snapshot)
	}
	return result
}

func collect(messages *[]Message) SendFunc {
	return func(message Message) error {
		*messages = append(*messages, message)
		return nil
	}
}

func completedSnapshot(id string) pythonapi.ArchiveJobSnapshot {
	return pythonapi.ArchiveJobSnapshot{ID: id, State: "completed", Filename: "archive.zip"}
}

func TestHandlerRegistersOnlyDownloadCapability(t *testing.T) {
	handler := NewHandler(&fakeArchiveOperations{})
	capabilities := handler.Capabilities()
	if len(capabilities) != 1 || capabilities[0] != CapabilityDownloadFile {
		t.Fatalf("capabilities = %#v, want only %q", capabilities, CapabilityDownloadFile)
	}
}

func TestHandlerCompletesExistingArchiveJob(t *testing.T) {
	archive := &fakeArchiveOperations{snapshots: map[string]pythonapi.ArchiveJobSnapshot{
		"task-1": completedSnapshot("task-1"),
	}}
	handler := NewHandler(archive)
	var sent []Message
	handler.Handle(context.Background(), Message{
		Type: TaskAssign, TaskID: "task-1", Action: CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://example.test/archive.zip","filename":"archive.zip"}`),
	}, collect(&sent))

	if archive.started {
		t.Fatal("existing archive job must be monitored, not started again")
	}
	if len(sent) != 3 || sent[0].Type != TaskAccepted || sent[1].Type != StorageHistory || sent[2].Type != TaskCompleted {
		t.Fatalf("messages = %#v, want accepted, history, completed", sent)
	}
}

func TestHandlerStartsExistingArchiveServiceAndMapsCompleted(t *testing.T) {
	snapshot := completedSnapshot("")
	archive := &fakeArchiveOperations{startSnapshot: &snapshot}
	handler := NewHandler(archive)
	var sent []Message
	handler.Handle(context.Background(), Message{
		Type: TaskAssign, TaskID: "task-start", Action: CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://example.test/archive.zip","filename":"archive.zip"}`),
	}, collect(&sent))

	if !archive.started || len(sent) != 3 || sent[0].Type != TaskAccepted || sent[1].Type != StorageHistory || sent[2].Type != TaskCompleted {
		t.Fatalf("messages = %#v, want existing service accepted, history, completed", sent)
	}
}

func TestHandlerFailsInvalidPayloadAndUnsupportedAction(t *testing.T) {
	handler := NewHandler(&fakeArchiveOperations{})
	for _, task := range []Message{
		{Type: TaskAssign, TaskID: "invalid", Action: CapabilityDownloadFile, Payload: []byte(`{}`)},
		{Type: TaskAssign, TaskID: "unsupported", Action: "convert_video", Payload: []byte(`{}`)},
	} {
		var sent []Message
		handler.Handle(context.Background(), task, collect(&sent))
		if len(sent) != 1 || sent[0].Type != TaskFailed {
			t.Fatalf("messages = %#v, want one task.failed", sent)
		}
	}
}

func TestHandlerRetriesExistingArchiveWithoutStartingAnotherDownload(t *testing.T) {
	archive := &fakeArchiveOperations{snapshots: map[string]pythonapi.ArchiveJobSnapshot{
		"archive-1": completedSnapshot("archive-1"),
	}}
	handler := NewHandler(archive)
	var sent []Message
	handler.Handle(context.Background(), Message{
		Type: TaskAssign, TaskID: "control-1", Action: CapabilityDownloadFile,
		Payload: []byte(`{"operation":"extract","archiveTaskId":"archive-1","password":"not logged"}`),
	}, collect(&sent))
	if archive.started || !archive.extractionRetried {
		t.Fatalf("control must retry extraction only: started=%v retried=%v", archive.started, archive.extractionRetried)
	}
	if len(sent) != 3 || sent[0].Type != TaskAccepted || sent[1].Type != StorageHistory || sent[2].Type != TaskCompleted {
		t.Fatalf("messages = %#v, want accepted, history, completed", sent)
	}
	if sent[0].TaskID != "control-1" || sent[2].TaskID != "control-1" {
		t.Fatalf("task IDs in accepted/completed must match control task ID: sent[0]=%s, sent[2]=%s", sent[0].TaskID, sent[2].TaskID)
	}
	if len(sent[1].StorageHistory.Jobs) != 1 || sent[1].StorageHistory.Jobs[0].ID != "archive-1" {
		t.Fatalf("storage history job ID must match target archive job: %#v", sent[1].StorageHistory)
	}
}

func TestHandlerMapsStartFailureToTaskFailed(t *testing.T) {
	archive := &fakeArchiveOperations{startErr: errors.New("disk unavailable"), snapshots: map[string]pythonapi.ArchiveJobSnapshot{}}
	handler := NewHandler(archive)
	var sent []Message
	handler.Handle(context.Background(), Message{
		Type: TaskAssign, TaskID: "task-2", Action: CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://example.test/archive.zip","filename":"archive.zip"}`),
	}, collect(&sent))

	if !archive.started || len(sent) != 2 || sent[0].Type != TaskAccepted || sent[1].Error.Code != "STORAGE_START_FAILED" {
		t.Fatalf("messages = %#v, want accepted then STORAGE_START_FAILED", sent)
	}
}

func TestHandlerCancellationStopsMonitoringWithoutCancellingArchive(t *testing.T) {
	archive := &fakeArchiveOperations{snapshots: map[string]pythonapi.ArchiveJobSnapshot{
		"task-3": {ID: "task-3", State: "downloading", Filename: "archive.zip"},
	}}
	handler := NewHandler(archive)
	handler.pollInterval = time.Hour
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	finished := make(chan struct{})
	go func() {
		handler.Handle(ctx, Message{
			Type: TaskAssign, TaskID: "task-3", Action: CapabilityDownloadFile,
			Payload: []byte(`{"url":"https://example.test/archive.zip","filename":"archive.zip"}`),
		}, func(Message) error { return nil })
		close(finished)
	}()

	time.Sleep(5 * time.Millisecond)
	cancel()
	select {
	case <-finished:
	case <-time.After(time.Second):
		t.Fatal("handler did not stop after context cancellation")
	}
	if archive.started {
		t.Fatal("existing archive job must not be cancelled or restarted on worker shutdown")
	}
}

type fakeYouTubeOperations struct {
	started   bool
	cancelled bool
	decided   bool
	applied   bool
	snapshots map[string]youtube.Snapshot
}

func (f *fakeYouTubeOperations) Start(id, sourceURL, filename, destination, audioURL string, headers map[string]string) error {
	f.started = true
	if f.snapshots == nil {
		f.snapshots = make(map[string]youtube.Snapshot)
	}
	f.snapshots[id] = youtube.Snapshot{
		ID:       id,
		State:    "completed",
		Filename: filename,
	}
	return nil
}

func (f *fakeYouTubeOperations) Cancel(id string) bool {
	f.cancelled = true
	return true
}

func (f *fakeYouTubeOperations) Delete(id string) bool {
	delete(f.snapshots, id)
	return true
}

func (f *fakeYouTubeOperations) SetVideoDecision(id, videoID, quality string) error {
	f.decided = true
	return nil
}

func (f *fakeYouTubeOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	f.applied = true
	return nil
}

func (f *fakeYouTubeOperations) Snapshot(id string) (youtube.Snapshot, bool) {
	s, ok := f.snapshots[id]
	return s, ok
}

func (f *fakeYouTubeOperations) Snapshots() []youtube.Snapshot {
	res := make([]youtube.Snapshot, 0, len(f.snapshots))
	for _, s := range f.snapshots {
		res = append(res, s)
	}
	return res
}

func (f *fakeYouTubeOperations) SetCanonicalID(id, canonicalID string) bool {
	return true
}

func TestHandlerRoutesYouTubeTaskToYouTubeOperations(t *testing.T) {
	archive := &fakeArchiveOperations{snapshots: map[string]pythonapi.ArchiveJobSnapshot{}}
	yt := &fakeYouTubeOperations{snapshots: map[string]youtube.Snapshot{}}
	handler := NewHandler(archive, yt)
	handler.pollInterval = time.Millisecond

	var sent []Message
	handler.Handle(context.Background(), Message{
		Type:   TaskAssign,
		TaskID: "yt-task-1",
		Action: CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://rr1---sn-example.googlevideo.com/videoplayback","filename":"video.mp4","source":"youtube"}`),
	}, collect(&sent))

	if !yt.started {
		t.Fatal("YouTube task was NOT routed to youtube operations")
	}
	if archive.started {
		t.Fatal("YouTube task was unexpectedly routed to archive operations!")
	}

	// Test control delegation to YouTube
	ytControl := &fakeYouTubeOperations{
		snapshots: map[string]youtube.Snapshot{
			"yt-task-2": {ID: "yt-task-2", State: "video_decision_required"},
		},
	}
	handlerControl := NewHandler(archive, ytControl)
	var controlSent []Message

	handlerControl.Handle(context.Background(), Message{
		Type:   TaskAssign,
		TaskID: "control-1",
		Action: CapabilityDownloadFile,
		Payload: []byte(`{"operation":"video_apply","archiveTaskId":"yt-task-2","decisions":{"vid1":"1080p"}}`),
	}, collect(&controlSent))

	if !ytControl.applied {
		t.Fatal("video_apply was not delegated to YouTube operations")
	}
}

func TestHandlerRoutesArchiveTaskToArchiveOperations(t *testing.T) {
	archive := &fakeArchiveOperations{
		snapshots: map[string]pythonapi.ArchiveJobSnapshot{},
		startSnapshot: &pythonapi.ArchiveJobSnapshot{
			State: "completed",
		},
	}
	yt := &fakeYouTubeOperations{snapshots: map[string]youtube.Snapshot{}}
	handler := NewHandler(archive, yt)
	handler.pollInterval = time.Millisecond

	var sent []Message
	handler.Handle(context.Background(), Message{
		Type:   TaskAssign,
		TaskID: "archive-task-1",
		Action: CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://download.mediafire.com/file.zip","filename":"file.zip"}`),
	}, collect(&sent))

	if !archive.started {
		t.Fatal("Archive task was NOT routed to archive operations")
	}
	if yt.started {
		t.Fatal("Archive task was unexpectedly routed to youtube operations!")
	}
}

func TestHandlerCookieMessages(t *testing.T) {
	tempDir := t.TempDir()
	t.Setenv("APPVIEW_STATE_DIR", tempDir)

	handler := NewHandler(nil, nil)

	// 1. Save cookies
	var sent []Message
	sampleCookies := "# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t2147483647\tTEST\tVALUE\n"
	savePayload, _ := json.Marshal(CookieRequestPayload{Platform: "youtube", Cookies: sampleCookies})
	handler.HandleCookieMessage(Message{
		Type:    CookieSave,
		TaskID:  "task-save-1",
		Payload: savePayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != CookieSave {
		t.Fatalf("expected CookieSave response, got %+v", sent)
	}
	saveRes, ok := sent[0].Result.(CookieSaveResult)
	if !ok || !saveRes.Success {
		t.Fatalf("expected success=true, got %+v", sent[0].Result)
	}

	// 4. Get cookies
	sent = nil
	handler.HandleCookieMessage(Message{
		Type:    CookieGet,
		TaskID:  "task-get-1",
		Payload: []byte(`{"platform":"youtube"}`),
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != CookieGet {
		t.Fatalf("expected CookieGet response, got %+v", sent)
	}
	getRes, ok := sent[0].Result.(CookieGetResult)
	if !ok || !getRes.Exists || getRes.Cookies != sampleCookies {
		t.Fatalf("expected matches sample cookies, got %+v", sent[0].Result)
	}
}

type fakeFacebookOperations struct {
	started   bool
	startErr  error
	snapshots map[string]facebook.Snapshot
}

func (f *fakeFacebookOperations) Start(id, _, filename, _, _ string, _ []facebook.DownloadItem, _ map[string]string) error {
	f.started = true
	if f.snapshots == nil {
		f.snapshots = make(map[string]facebook.Snapshot)
	}
	f.snapshots[id] = facebook.Snapshot{ID: id, State: "completed", Filename: filename}
	return f.startErr
}

func (f *fakeFacebookOperations) Cancel(id string) bool {
	_, ok := f.snapshots[id]
	return ok
}

func (f *fakeFacebookOperations) Delete(id string) bool {
	delete(f.snapshots, id)
	return true
}

func (f *fakeFacebookOperations) SetVideoDecision(_, _, _ string) error {
	return nil
}

func (f *fakeFacebookOperations) ApplyVideoDecisions(_ string, _ map[string]string) error {
	return nil
}

func (f *fakeFacebookOperations) Snapshot(id string) (facebook.Snapshot, bool) {
	s, ok := f.snapshots[id]
	return s, ok
}

func (f *fakeFacebookOperations) Snapshots() []facebook.Snapshot {
	var list []facebook.Snapshot
	for _, s := range f.snapshots {
		list = append(list, s)
	}
	return list
}

func (f *fakeFacebookOperations) SetCanonicalID(_, _ string) bool {
	return true
}

func TestHandlerRoutesToFacebook(t *testing.T) {
	fb := &fakeFacebookOperations{}
	handler := NewHandler(nil, fb)
	handler.pollInterval = time.Millisecond

	var sent []Message
	handler.Handle(context.Background(), Message{
		Type:    TaskAssign,
		TaskID:  "fb-task-1",
		Action:  CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://www.facebook.com/share/r/1C583twmiP/","filename":"reel.mp4","source":"facebook"}`),
	}, collect(&sent))

	if !fb.started {
		t.Fatalf("expected facebookOperations.Start to be called")
	}
	if len(sent) < 3 || sent[0].Type != TaskAccepted || sent[len(sent)-1].Type != TaskCompleted {
		t.Fatalf("expected TaskAccepted and TaskCompleted, got %+v", sent)
	}
}

type fakeInstagramOperations struct {
	started   bool
	startErr  error
	snapshots map[string]instagram.Snapshot
}

func (f *fakeInstagramOperations) Start(id, _, filename, _, _ string, _ []instagram.DownloadItem, _ map[string]string) error {
	f.started = true
	if f.snapshots == nil {
		f.snapshots = make(map[string]instagram.Snapshot)
	}
	f.snapshots[id] = instagram.Snapshot{ID: id, State: "completed", Filename: filename}
	return f.startErr
}

func (f *fakeInstagramOperations) Cancel(id string) bool {
	_, ok := f.snapshots[id]
	return ok
}

func (f *fakeInstagramOperations) Delete(id string) bool {
	delete(f.snapshots, id)
	return true
}

func (f *fakeInstagramOperations) SetVideoDecision(_, _, _ string) error {
	return nil
}

func (f *fakeInstagramOperations) ApplyVideoDecisions(_ string, _ map[string]string) error {
	return nil
}

func (f *fakeInstagramOperations) Snapshot(id string) (instagram.Snapshot, bool) {
	s, ok := f.snapshots[id]
	return s, ok
}

func (f *fakeInstagramOperations) Snapshots() []instagram.Snapshot {
	var list []instagram.Snapshot
	for _, s := range f.snapshots {
		list = append(list, s)
	}
	return list
}

func (f *fakeInstagramOperations) SetCanonicalID(_, _ string) bool {
	return true
}

func TestHandlerRoutesToInstagram(t *testing.T) {
	ig := &fakeInstagramOperations{}
	handler := NewHandler(nil, ig)
	handler.pollInterval = time.Millisecond

	var sent []Message
	handler.Handle(context.Background(), Message{
		Type:    TaskAssign,
		TaskID:  "ig-task-1",
		Action:  CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://www.instagram.com/p/DBcd123/","filename":"post.jpg","source":"instagram"}`),
	}, collect(&sent))

	if !ig.started {
		t.Fatalf("expected instagramOperations.Start to be called")
	}
	if len(sent) < 3 || sent[0].Type != TaskAccepted || sent[len(sent)-1].Type != TaskCompleted {
		t.Fatalf("expected TaskAccepted and TaskCompleted, got %+v", sent)
	}
}

type fakeXOperations struct {
	started   bool
	snapshots map[string]x.Snapshot
}

func (f *fakeXOperations) Start(id, sourceURL, filename, destination, audioURL string, items []x.DownloadItem, headers map[string]string) error {
	f.started = true
	if f.snapshots == nil {
		f.snapshots = make(map[string]x.Snapshot)
	}
	f.snapshots[id] = x.Snapshot{
		ID:       id,
		Filename: filename,
		State:    "completed",
	}
	return nil
}

func (f *fakeXOperations) Cancel(_ string) bool { return true }
func (f *fakeXOperations) Delete(_ string) bool { return true }
func (f *fakeXOperations) SetVideoDecision(_, _, _ string) error { return nil }
func (f *fakeXOperations) ApplyVideoDecisions(_ string, _ map[string]string) error { return nil }

func (f *fakeXOperations) Snapshot(id string) (x.Snapshot, bool) {
	s, ok := f.snapshots[id]
	return s, ok
}

func (f *fakeXOperations) Snapshots() []x.Snapshot {
	var list []x.Snapshot
	for _, s := range f.snapshots {
		list = append(list, s)
	}
	return list
}

func (f *fakeXOperations) SetCanonicalID(_, _ string) bool {
	return true
}

func TestHandlerRoutesToX(t *testing.T) {
	xOps := &fakeXOperations{}
	handler := NewHandler(nil, xOps)
	handler.pollInterval = time.Millisecond

	var sent []Message
	handler.Handle(context.Background(), Message{
		Type:    TaskAssign,
		TaskID:  "x-task-1",
		Action:  CapabilityDownloadFile,
		Payload: []byte(`{"url":"https://x.com/user/status/123456","filename":"[X]_post_123456_01.jpeg","source":"x"}`),
	}, collect(&sent))

	if !xOps.started {
		t.Fatalf("expected xOperations.Start to be called")
	}
	if len(sent) < 3 || sent[0].Type != TaskAccepted || sent[len(sent)-1].Type != TaskCompleted {
		t.Fatalf("expected TaskAccepted and TaskCompleted, got %+v", sent)
	}
}

func TestHandlerFolderTreeMessage(t *testing.T) {
	tempDir := t.TempDir()
	subDir := filepath.Join(tempDir, "TestFolder")
	if err := os.Mkdir(subDir, 0755); err != nil {
		t.Fatalf("failed to create temp test folder: %v", err)
	}

	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	handler := NewHandler(nil, nil)
	var sent []Message
	handler.HandleFolderTreeMessage(Message{
		Type:   FolderTreeGet,
		TaskID: "tree-task-1",
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderTreeGet {
		t.Fatalf("expected 1 FolderTreeGet message, got %+v", sent)
	}

	res, ok := sent[0].Result.(FolderTreeResult)
	if !ok {
		t.Fatalf("expected FolderTreeResult, got %T", sent[0].Result)
	}

	if len(res.Data) != 1 || res.Data[0].Name != "TestFolder" {
		t.Fatalf("expected folder TestFolder, got %+v", res.Data)
	}
}

func TestHandlerFolderContentsMessage(t *testing.T) {
	tempDir := t.TempDir()
	subDir := filepath.Join(tempDir, "SubDir")
	if err := os.Mkdir(subDir, 0755); err != nil {
		t.Fatalf("failed to create temp test folder: %v", err)
	}

	testPic := filepath.Join(tempDir, "photo.jpg")
	if err := os.WriteFile(testPic, []byte("fake-jpeg"), 0644); err != nil {
		t.Fatalf("failed to create temp test picture: %v", err)
	}

	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	handler := NewHandler(nil, nil)
	var sent []Message
	payload, _ := json.Marshal(FolderContentsRequestPayload{
		Path: "",
	})
	handler.HandleFolderContentsMessage(Message{
		Type:    FolderContentsGet,
		TaskID:  "contents-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderContentsGet {
		t.Fatalf("expected 1 FolderContentsGet message, got %+v", sent)
	}

	res, ok := sent[0].Result.(FolderContentsResult)
	if !ok {
		t.Fatalf("expected FolderContentsResult, got %T", sent[0].Result)
	}

	if res.TotalFolders != 1 || len(res.Folders) != 1 || res.Folders[0].Name != "SubDir" {
		t.Fatalf("expected 1 folder SubDir, got %+v", res.Folders)
	}
	if res.Folders[0].ModTime.IsZero() {
		t.Fatalf("expected non-zero ModTime for folder, got zero")
	}

	if res.TotalPictures != 1 || len(res.Pictures) != 1 || res.Pictures[0].Name != "photo.jpg" {
		t.Fatalf("expected 1 picture photo.jpg, got %+v", res.Pictures)
	}
}

func TestHandlerFolderCreateMessage(t *testing.T) {
	tempRoot := t.TempDir()
	origRoot := configs.DEFAULT_ROOT_PATH
	origDrives := configs.STORAGE_DRIVES
	configs.DEFAULT_ROOT_PATH = tempRoot
	configs.STORAGE_DRIVES = []configs.StorageDrive{
		{ID: "HDD", Name: "HDD", Path: tempRoot, Available: true},
	}
	defer func() {
		configs.DEFAULT_ROOT_PATH = origRoot
		configs.STORAGE_DRIVES = origDrives
	}()

	h := &Handler{}
	var sent []Message

	// 1. Success create folder
	payload, _ := json.Marshal(FolderCreateRequestPayload{
		Drive: "HDD",
		Path:  "",
		Name:  "TestNewFolder",
	})
	h.HandleFolderCreateMessage(Message{
		Type:    FolderCreate,
		TaskID:  "create-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderCreate {
		t.Fatalf("expected 1 FolderCreate message, got %+v", sent)
	}
	if sent[0].Error != nil {
		t.Fatalf("unexpected error: %+v", sent[0].Error)
	}
	res, ok := sent[0].Result.(FolderCreateResult)
	if !ok || res.Data == nil || res.Data.Name != "TestNewFolder" {
		t.Fatalf("expected FolderCreateResult with Name 'TestNewFolder', got %+v", sent[0].Result)
	}

	// 2. Duplicate folder error
	sent = nil
	h.HandleFolderCreateMessage(Message{
		Type:    FolderCreate,
		TaskID:  "create-task-2",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "FOLDER_ALREADY_EXISTS" {
		t.Fatalf("expected FOLDER_ALREADY_EXISTS, got %+v", sent)
	}

	// 3. Empty name error
	sent = nil
	emptyPayload, _ := json.Marshal(FolderCreateRequestPayload{
		Drive: "HDD",
		Path:  "",
		Name:  "   ",
	})
	h.HandleFolderCreateMessage(Message{
		Type:    FolderCreate,
		TaskID:  "create-task-3",
		Payload: emptyPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "INVALID_FOLDER_NAME" {
		t.Fatalf("expected INVALID_FOLDER_NAME, got %+v", sent)
	}
}

func TestHandlerFolderRenameMessage(t *testing.T) {
	tempRoot := t.TempDir()
	origRoot := configs.DEFAULT_ROOT_PATH
	origDrives := configs.STORAGE_DRIVES
	configs.DEFAULT_ROOT_PATH = tempRoot
	configs.STORAGE_DRIVES = []configs.StorageDrive{
		{ID: "HDD", Name: "HDD", Path: tempRoot, Available: true},
	}
	defer func() {
		configs.DEFAULT_ROOT_PATH = origRoot
		configs.STORAGE_DRIVES = origDrives
	}()

	subDir := filepath.Join(tempRoot, "OldFolder")
	if err := os.MkdirAll(subDir, 0755); err != nil {
		t.Fatal(err)
	}

	h := &Handler{}
	var sent []Message

	// 1. Success rename
	payload, _ := json.Marshal(FolderRenameRequestPayload{
		Drive:   "HDD",
		Path:    "OldFolder",
		NewName: "NewFolder",
	})
	h.HandleFolderRenameMessage(Message{
		Type:    FolderRename,
		TaskID:  "rename-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderRename {
		t.Fatalf("expected 1 FolderRename message, got %+v", sent)
	}
	if sent[0].Error != nil {
		t.Fatalf("unexpected error: %+v", sent[0].Error)
	}
	res, ok := sent[0].Result.(FolderRenameResult)
	if !ok || res.Data == nil || res.Data.Name != "NewFolder" {
		t.Fatalf("expected FolderRenameResult with Name 'NewFolder', got %+v", sent[0].Result)
	}

	// 2. Empty new name
	sent = nil
	emptyPayload, _ := json.Marshal(FolderRenameRequestPayload{
		Drive:   "HDD",
		Path:    "NewFolder",
		NewName: "   ",
	})
	h.HandleFolderRenameMessage(Message{
		Type:    FolderRename,
		TaskID:  "rename-task-2",
		Payload: emptyPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "INVALID_FOLDER_NAME" {
		t.Fatalf("expected INVALID_FOLDER_NAME, got %+v", sent)
	}

	// 3. Rename root path (not allowed)
	sent = nil
	rootPayload, _ := json.Marshal(FolderRenameRequestPayload{
		Drive:   "HDD",
		Path:    "",
		NewName: "ShouldFail",
	})
	h.HandleFolderRenameMessage(Message{
		Type:    FolderRename,
		TaskID:  "rename-task-3",
		Payload: rootPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "INVALID_PATH" {
		t.Fatalf("expected INVALID_PATH, got %+v", sent)
	}
}

func TestHandlerFolderDeleteMessage(t *testing.T) {
	tempRoot := t.TempDir()
	origRoot := configs.DEFAULT_ROOT_PATH
	origDrives := configs.STORAGE_DRIVES
	configs.DEFAULT_ROOT_PATH = tempRoot
	configs.STORAGE_DRIVES = []configs.StorageDrive{
		{ID: "HDD", Name: "HDD", Path: tempRoot, Available: true},
	}
	defer func() {
		configs.DEFAULT_ROOT_PATH = origRoot
		configs.STORAGE_DRIVES = origDrives
	}()

	subDir := filepath.Join(tempRoot, "ToDelete")
	if err := os.MkdirAll(subDir, 0755); err != nil {
		t.Fatal(err)
	}

	h := &Handler{}
	var sent []Message

	// 1. Success delete
	payload, _ := json.Marshal(FolderDeleteRequestPayload{
		Drive: "HDD",
		Path:  "ToDelete",
	})
	h.HandleFolderDeleteMessage(Message{
		Type:    FolderDelete,
		TaskID:  "delete-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderDelete {
		t.Fatalf("expected 1 FolderDelete message, got %+v", sent)
	}
	if sent[0].Error != nil {
		t.Fatalf("unexpected error: %+v", sent[0].Error)
	}
	res, ok := sent[0].Result.(FolderDeleteResult)
	if !ok || !res.Deleted || res.Path != "ToDelete" {
		t.Fatalf("expected FolderDeleteResult with Deleted true, got %+v", sent[0].Result)
	}
	if _, err := os.Stat(subDir); !os.IsNotExist(err) {
		t.Fatalf("expected folder on disk to be removed, but stat was: %v", err)
	}

	// 2. Delete root path (not allowed)
	sent = nil
	rootPayload, _ := json.Marshal(FolderDeleteRequestPayload{
		Drive: "HDD",
		Path:  "",
	})
	h.HandleFolderDeleteMessage(Message{
		Type:    FolderDelete,
		TaskID:  "delete-task-2",
		Payload: rootPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "INVALID_PATH" {
		t.Fatalf("expected INVALID_PATH, got %+v", sent)
	}

	// 3. Delete non-existent folder
	sent = nil
	notFoundPayload, _ := json.Marshal(FolderDeleteRequestPayload{
		Drive: "HDD",
		Path:  "NoSuchFolder",
	})
	h.HandleFolderDeleteMessage(Message{
		Type:    FolderDelete,
		TaskID:  "delete-task-3",
		Payload: notFoundPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "FOLDER_NOT_FOUND" {
		t.Fatalf("expected FOLDER_NOT_FOUND, got %+v", sent)
	}
}

func TestHandlerFolderCopyMessage(t *testing.T) {
	tempDir := t.TempDir()
	srcDir := filepath.Join(tempDir, "SourceFolder")
	if err := os.Mkdir(srcDir, 0755); err != nil {
		t.Fatalf("failed to create source folder: %v", err)
	}
	testFile := filepath.Join(srcDir, "sample.txt")
	if err := os.WriteFile(testFile, []byte("hello world"), 0644); err != nil {
		t.Fatalf("failed to create test file: %v", err)
	}

	destParent := filepath.Join(tempDir, "DestParent")
	if err := os.Mkdir(destParent, 0755); err != nil {
		t.Fatalf("failed to create dest parent folder: %v", err)
	}

	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	h := NewHandler(nil, nil)

	// 1. Successful copy
	var sent []Message
	payload, _ := json.Marshal(FolderCopyRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "SourceFolder",
		DestDrive: "HDD",
		DestPath:  "DestParent",
		Type:      "folder",
	})
	h.HandleFolderCopyMessage(Message{
		Type:    FolderCopy,
		TaskID:  "copy-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderCopy {
		t.Fatalf("expected 1 FolderCopy message, got %+v", sent)
	}
	if sent[0].Error != nil {
		t.Fatalf("unexpected error: %+v", sent[0].Error)
	}
	res, ok := sent[0].Result.(FolderCopyResult)
	if !ok || !res.Copied || res.SrcPath != "SourceFolder" {
		t.Fatalf("expected FolderCopyResult with Copied true, got %+v", sent[0].Result)
	}

	copiedTarget := filepath.Join(destParent, "SourceFolder")
	if _, err := os.Stat(copiedTarget); os.IsNotExist(err) {
		t.Fatalf("expected copied folder to exist at %s, but got error: %v", copiedTarget, err)
	}
	copiedSample := filepath.Join(copiedTarget, "sample.txt")
	if _, err := os.Stat(copiedSample); os.IsNotExist(err) {
		t.Fatalf("expected copied sample.txt to exist, but got: %v", err)
	}

	// 2. Circular copy prevention
	sent = nil
	circPayload, _ := json.Marshal(FolderCopyRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "SourceFolder",
		DestDrive: "HDD",
		DestPath:  "SourceFolder/Sub",
		Type:      "folder",
	})
	h.HandleFolderCopyMessage(Message{
		Type:    FolderCopy,
		TaskID:  "copy-task-2",
		Payload: circPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "CIRCULAR_COPY" {
		t.Fatalf("expected CIRCULAR_COPY, got %+v", sent)
	}

	// 3. Source not found
	sent = nil
	notFoundPayload, _ := json.Marshal(FolderCopyRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "NonExistentFolder",
		DestDrive: "HDD",
		DestPath:  "DestParent",
		Type:      "folder",
	})
	h.HandleFolderCopyMessage(Message{
		Type:    FolderCopy,
		TaskID:  "copy-task-3",
		Payload: notFoundPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "SOURCE_NOT_FOUND" {
		t.Fatalf("expected SOURCE_NOT_FOUND, got %+v", sent)
	}
}

func TestHandlerFolderMoveMessage(t *testing.T) {
	tempDir := t.TempDir()
	srcDir := filepath.Join(tempDir, "MoveSourceFolder")
	if err := os.Mkdir(srcDir, 0755); err != nil {
		t.Fatalf("failed to create source folder: %v", err)
	}
	testFile := filepath.Join(srcDir, "sample.txt")
	if err := os.WriteFile(testFile, []byte("hello move"), 0644); err != nil {
		t.Fatalf("failed to create test file: %v", err)
	}

	destParent := filepath.Join(tempDir, "MoveDestParent")
	if err := os.Mkdir(destParent, 0755); err != nil {
		t.Fatalf("failed to create dest parent folder: %v", err)
	}

	oldRoot := configs.DEFAULT_ROOT_PATH
	configs.DEFAULT_ROOT_PATH = tempDir
	defer func() { configs.DEFAULT_ROOT_PATH = oldRoot }()

	h := NewHandler(nil, nil)

	// 1. Successful move
	var sent []Message
	payload, _ := json.Marshal(FolderMoveRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "MoveSourceFolder",
		DestDrive: "HDD",
		DestPath:  "MoveDestParent",
		Type:      "folder",
	})
	h.HandleFolderMoveMessage(Message{
		Type:    FolderMove,
		TaskID:  "move-task-1",
		Payload: payload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Type != FolderMove {
		t.Fatalf("expected 1 FolderMove message, got %+v", sent)
	}
	if sent[0].Error != nil {
		t.Fatalf("unexpected error: %+v", sent[0].Error)
	}
	res, ok := sent[0].Result.(FolderMoveResult)
	if !ok || !res.Moved || res.SrcPath != "MoveSourceFolder" {
		t.Fatalf("expected FolderMoveResult with Moved true, got %+v", sent[0].Result)
	}

	movedTarget := filepath.Join(destParent, "MoveSourceFolder")
	if _, err := os.Stat(movedTarget); os.IsNotExist(err) {
		t.Fatalf("expected moved folder to exist at %s, but got error: %v", movedTarget, err)
	}
	if _, err := os.Stat(srcDir); !os.IsNotExist(err) {
		t.Fatalf("expected original source folder to be gone, but it still exists: %s", srcDir)
	}

	// 2. Circular move prevention
	sent = nil
	circPayload, _ := json.Marshal(FolderMoveRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "MoveDestParent/MoveSourceFolder",
		DestDrive: "HDD",
		DestPath:  "MoveDestParent/MoveSourceFolder/Sub",
		Type:      "folder",
	})
	h.HandleFolderMoveMessage(Message{
		Type:    FolderMove,
		TaskID:  "move-task-2",
		Payload: circPayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "CIRCULAR_MOVE" {
		t.Fatalf("expected CIRCULAR_MOVE, got %+v", sent)
	}

	// 3. Same location prevention
	sent = nil
	samePayload, _ := json.Marshal(FolderMoveRequestPayload{
		SrcDrive:  "HDD",
		SrcPath:   "MoveDestParent/MoveSourceFolder",
		DestDrive: "HDD",
		DestPath:  "MoveDestParent",
		Type:      "folder",
	})
	h.HandleFolderMoveMessage(Message{
		Type:    FolderMove,
		TaskID:  "move-task-3",
		Payload: samePayload,
	}, collect(&sent))

	if len(sent) != 1 || sent[0].Error == nil || sent[0].Error.Code != "SAME_LOCATION" {
		t.Fatalf("expected SAME_LOCATION, got %+v", sent)
	}
}
