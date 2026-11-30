package downloader

import (
	"archive/zip"
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestValidateDownloadOptions(t *testing.T) {
	if err := ValidateDownloadOptions(DownloadArchiveOptions{}); err == nil {
		t.Error("kỳ vọng lỗi khi các trường bắt buộc rỗng")
	}

	opts := DownloadArchiveOptions{
		JobID:    "job-1",
		URL:      "http://example.com/file.zip",
		Filename: "file.zip",
	}
	if err := ValidateDownloadOptions(opts); err != nil {
		t.Errorf("không kỳ vọng lỗi: %v", err)
	}
}

func TestResolveArchiveStaging(t *testing.T) {
	tempRoot := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempRoot)

	stagingDir, finalPath, err := ResolveArchiveStaging("", "mediafire", "job-123", "archive.zip")
	if err != nil {
		t.Fatalf("ResolveArchiveStaging lỗi: %v", err)
	}

	expectedDir := filepath.Join(tempRoot, "downloads", "archives", "job-123")
	if stagingDir != expectedDir {
		t.Errorf("got %q, want %q", stagingDir, expectedDir)
	}

	expectedFinal := filepath.Join(expectedDir, "archive.zip")
	if finalPath != expectedFinal {
		t.Errorf("got %q, want %q", finalPath, expectedFinal)
	}

	if _, err := os.Stat(stagingDir); os.IsNotExist(err) {
		t.Error("thư mục staging chưa được tạo thực tế")
	}
}

func TestParseContentRange(t *testing.T) {
	cases := []struct {
		input string
		want  int64
	}{
		{"bytes 0-0/1048576", 1048576},
		{"bytes 100-200/5000", 5000},
		{"invalid", 0},
		{"", 0},
	}

	for _, c := range cases {
		got := parseContentRange(c.input)
		if got != c.want {
			t.Errorf("parseContentRange(%q) = %d; want %d", c.input, got, c.want)
		}
	}
}

func TestCalculateChunkRanges(t *testing.T) {
	ranges := CalculateChunkRanges(100, 4)
	if len(ranges) != 4 {
		t.Fatalf("got %d ranges, want 4", len(ranges))
	}
	if ranges[0].start != 0 || ranges[0].end != 24 {
		t.Errorf("range 0: got [%d-%d], want [0-24]", ranges[0].start, ranges[0].end)
	}
	if ranges[3].start != 75 || ranges[3].end != 99 {
		t.Errorf("range 3: got [%d-%d], want [75-99]", ranges[3].start, ranges[3].end)
	}
}

func TestDownloadArchive_SingleStreamServer(t *testing.T) {
	tempRoot := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempRoot)

	payload := []byte("hello appview archive test content 1234567890")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payload)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer server.Close()

	opts := DownloadArchiveOptions{
		JobID:    "job-test-single",
		URL:      server.URL + "/test.zip",
		Filename: "test.zip",
		Client:   server.Client(),
	}

	res, err := DownloadArchive(context.Background(), opts)
	if err != nil {
		t.Fatalf("DownloadArchive lỗi: %v", err)
	}

	if res.TotalBytes != int64(len(payload)) {
		t.Errorf("got %d bytes, want %d", res.TotalBytes, len(payload))
	}

	content, rErr := os.ReadFile(res.FilePath)
	if rErr != nil {
		t.Fatalf("không đọc được tệp đã tải: %v", rErr)
	}
	if string(content) != string(payload) {
		t.Errorf("nội dung tệp tải về không khớp: got %q, want %q", string(content), string(payload))
	}
}

func TestRegistry_Lifecycle(t *testing.T) {
	tempRoot := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempRoot)

	payload := []byte("dummy file content for registry test")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(payload)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer server.Close()

	reg := GetRegistry()
	jobID := fmt.Sprintf("test-reg-%d", time.Now().UnixNano())

	opts := DownloadArchiveOptions{
		JobID:    jobID,
		URL:      server.URL + "/file.zip",
		Filename: "file.zip",
		Client:   server.Client(),
	}

	if err := reg.StartJob(opts); err != nil {
		t.Fatalf("StartJob lỗi: %v", err)
	}

	snap, exists := reg.GetSnapshot(jobID)
	if !exists {
		t.Fatal("kỳ vọng snapshot tồn tại sau khi StartJob")
	}
	if snap.JobID != jobID {
		t.Errorf("got jobID %s, want %s", snap.JobID, jobID)
	}

	// Đợi hoàn thành
	var finalSnap ArchiveJobSnapshot
	for i := 0; i < 20; i++ {
		time.Sleep(50 * time.Millisecond)
		s, _ := reg.GetSnapshot(jobID)
		if s.Status == "downloaded" || s.Status == "extracting" || s.Status == "completed" || s.Status == "failed" {
			finalSnap = s
			break
		}
	}

	if finalSnap.Status != "downloaded" && finalSnap.Status != "extracting" && finalSnap.Status != "completed" {
		t.Errorf("got status %s, want downloaded, extracting, or completed", finalSnap.Status)
	}
	if finalSnap.Progress != 100 {
		t.Errorf("got progress %d, want 100", finalSnap.Progress)
	}
}

func createTestZipBytes(t *testing.T, filename, content string) []byte {
	buf := new(bytes.Buffer)
	w := zip.NewWriter(buf)
	f, err := w.Create(filename)
	if err != nil {
		t.Fatalf("Không thể tạo entry zip: %v", err)
	}
	_, _ = f.Write([]byte(content))
	_ = w.Close()
	return buf.Bytes()
}

func TestRegistry_ConcurrentExtractQueue(t *testing.T) {
	tempRoot := t.TempDir()
	t.Setenv("STORAGE_STATE_DIR", tempRoot)

	// Tạo một server cung cấp file zip hợp lệ
	zipData := createTestZipBytes(t, "document.txt", "Concurrent queue test content")
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", fmt.Sprintf("%d", len(zipData)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(zipData)
	}))
	defer server.Close()

	reg := GetRegistry()
	jobIDs := []string{
		fmt.Sprintf("concurrent-queue-1-%d", time.Now().UnixNano()),
		fmt.Sprintf("concurrent-queue-2-%d", time.Now().UnixNano()),
		fmt.Sprintf("concurrent-queue-3-%d", time.Now().UnixNano()),
	}

	// Khởi chạy đồng thời 3 tác vụ tải
	for i, jid := range jobIDs {
		opts := DownloadArchiveOptions{
			JobID:    jid,
			URL:      server.URL + fmt.Sprintf("/file_%d.zip", i),
			Filename: fmt.Sprintf("bundle_%d.zip", i),
			Client:   server.Client(),
		}
		if err := reg.StartJob(opts); err != nil {
			t.Fatalf("StartJob %s lỗi: %v", jid, err)
		}
	}

	// Theo dõi trạng thái của 3 tác vụ trong suốt quá trình
	maxExtractingCount := 0
	observedDownloadedState := false
	start := time.Now()

	for time.Since(start) < 6*time.Second {
		extractingCount := 0
		completedCount := 0

		for _, jid := range jobIDs {
			snap, exists := reg.GetSnapshot(jid)
			if !exists {
				continue
			}
			if snap.Status == "downloaded" {
				observedDownloadedState = true
			}
			if snap.Status == "extracting" {
				extractingCount++
			}
			if snap.Status == "completed" {
				completedCount++
			}
		}

		if extractingCount > maxExtractingCount {
			maxExtractingCount = extractingCount
		}

		// Nếu cả 3 job đã hoàn tất
		if completedCount == len(jobIDs) {
			break
		}

		time.Sleep(20 * time.Millisecond)
	}

	// 1. Kiểm tra tối đa số tác vụ cùng giải nén tại một thời điểm <= 1
	if maxExtractingCount > 1 {
		t.Errorf("Kỳ vọng tối đa 1 tác vụ ở trạng thái 'extracting' cùng lúc, thực tế đạt: %d", maxExtractingCount)
	} else {
		t.Logf("Xác thực hàng đợi giải nén thành công: max extracting đồng thời = %d", maxExtractingCount)
	}

	// 2. Kiểm tra đã có tác vụ chuyển qua trạng thái đệm/hàng đợi 'downloaded'
	if !observedDownloadedState {
		t.Log("Lưu ý: Không quan sát thấy trạng thái downloaded (có thể giải nén quá nhanh)")
	} else {
		t.Log("Đã quan sát thấy trạng thái 'downloaded' đóng vai trò bước đệm / hàng đợi!")
	}

	// 3. Kiểm tra cả 3 job đều hoàn tất thành công 100%
	for _, jid := range jobIDs {
		snap, exists := reg.GetSnapshot(jid)
		if !exists {
			t.Errorf("Job %s không tìm thấy snapshot", jid)
			continue
		}
		if snap.Status != "completed" {
			t.Errorf("Job %s trạng thái cuối là %s, kỳ vọng 'completed' (lỗi: %s)", jid, snap.Status, snap.ErrorReason)
		}
		if snap.Progress != 100 {
			t.Errorf("Job %s tiến độ là %d%%, kỳ vọng 100%%", jid, snap.Progress)
		}
	}
}

func TestRegistry_RetryExtract(t *testing.T) {
	tmpDir := t.TempDir()
	zipPath := filepath.Join(tmpDir, "retry_test.zip")

	// Tạo một file zip thực tế
	zipFile, err := os.Create(zipPath)
	if err != nil {
		t.Fatalf("Không thể tạo zip file: %v", err)
	}
	w := zip.NewWriter(zipFile)
	f, err := w.Create("secret.txt")
	if err != nil {
		t.Fatalf("Không thể tạo entry trong zip: %v", err)
	}
	_, _ = f.Write([]byte("Secret Content Unlocked!"))
	_ = w.Close()
	_ = zipFile.Close()

	r := GetRegistry()
	jobID := fmt.Sprintf("retry-test-%d", time.Now().UnixNano())

	// Đăng ký job giả lập đang ở trạng thái warning (sai pass / cần pass)
	r.mu.Lock()
	r.jobs[jobID] = &activeJob{
		snapshot: ArchiveJobSnapshot{
			JobID:            jobID,
			FilePath:         zipPath,
			Status:           "warning",
			ErrorCode:        "PASSWORD_REQUIRED",
			ErrorReason:      "Password required",
			PasswordRequired: true,
			Progress:         100,
		},
	}
	r.mu.Unlock()

	// Gọi RetryExtract
	err = r.RetryExtract(jobID, "")
	if err != nil {
		t.Fatalf("RetryExtract thất bại: %v", err)
	}

	// Đợi quá trình giải nén hoàn tất
	deadline := time.Now().Add(5 * time.Second)
	var finalStatus string
	for time.Now().Before(deadline) {
		snap, ok := r.GetSnapshot(jobID)
		if ok && snap.Status == "completed" {
			finalStatus = snap.Status
			break
		}
		time.Sleep(50 * time.Millisecond)
	}

	if finalStatus != "completed" {
		snap, _ := r.GetSnapshot(jobID)
		t.Fatalf("Kỳ vọng status là 'completed', nhưng là '%s' (lỗi: %s)", snap.Status, snap.ErrorReason)
	}

	// Xác minh file zip gốc đã tự động xóa
	if _, statErr := os.Stat(zipPath); !os.IsNotExist(statErr) {
		t.Errorf("Kỳ vọng file zip gốc đã bị xóa sau khi RetryExtract thành công, nhưng vẫn tồn tại: %s", zipPath)
	}
}
