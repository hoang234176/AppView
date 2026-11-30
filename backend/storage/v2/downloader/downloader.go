package downloader

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"backend/multidownload"
	v2utils "backend/v2/utils"
)

const (
	// DefaultConcurrency là số luồng tải song song mặc định khi không chỉ định.
	DefaultConcurrency = 4

	// MaxConcurrency là giới hạn trên số luồng tải song song (cố định tối đa 4 luồng).
	MaxConcurrency = 4

	// MinChunkSize là kích thước tối thiểu (5MB) để kích hoạt tải đa luồng qua HTTP Range.
	MinChunkSize = 5 * 1024 * 1024

	// BufferSize là kích thước bộ đệm I/O khi stream từng chunk (128 KB).
	BufferSize = 128 * 1024
)

// DownloadArchiveOptions chứa các tham số đầu vào cho tác vụ tải tệp nén v2.
type DownloadArchiveOptions struct {
	JobID       string
	DriveID     string
	Source      string
	URL         string
	Filename    string
	Password    string
	Concurrency int
	Headers     map[string]string
	Client      *http.Client
	OnProgress  func(downloaded int64, total int64, speed int64)
}

// DownloadResult lưu lại kết quả sau khi hoàn thành bước tải về thư mục staging.
type DownloadResult struct {
	JobID       string
	DriveID     string
	FilePath    string
	TotalBytes  int64
	Downloaded  int64
	MultiStream bool
	Streams     int
	Duration    time.Duration
}

// ValidateDownloadOptions kiểm tra tính hợp lệ của tham số cấu hình tải về.
func ValidateDownloadOptions(opts DownloadArchiveOptions) error {
	if strings.TrimSpace(opts.JobID) == "" {
		return errors.New("job ID cannot be empty")
	}
	if strings.TrimSpace(opts.URL) == "" {
		return errors.New("URL cannot be empty")
	}
	if strings.TrimSpace(opts.Filename) == "" {
		return errors.New("filename cannot be empty")
	}
	return nil
}

// ResolveArchiveStaging tạo thư mục staging trên ổ đĩa đích và chuẩn bị đường dẫn tệp.
func ResolveArchiveStaging(driveID, source, jobID, filename string) (string, string, error) {
	cleanJob := strings.TrimSpace(jobID)

	targetDir, _, err := v2utils.EnsureDownloadTarget(driveID, v2utils.CategoryArchive, cleanJob)
	if err != nil {
		return "", "", fmt.Errorf("failed to create staging directory: %w", err)
	}

	cleanFilename := filepath.Base(filepath.Clean(filename))
	destPath := filepath.Join(targetDir, cleanFilename)
	return targetDir, destPath, nil
}

// ProbeRemoteResource thăm dò máy chủ nguồn bằng HTTP Range 0-0 để xác định kích thước và khả năng đa luồng.
func ProbeRemoteResource(ctx context.Context, client *http.Client, targetURL string, headers map[string]string) (int64, bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		return 0, false, err
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	req.Header.Set("Range", "bytes=0-0")

	resp, err := client.Do(req)
	if err != nil {
		return 0, false, err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return 0, false, fmt.Errorf("server returned HTTP %d while probing resource", resp.StatusCode)
	}

	// Trường hợp 206 Partial Content: hỗ trợ tải đa luồng
	if resp.StatusCode == http.StatusPartialContent {
		contentRange := resp.Header.Get("Content-Range")
		totalSize := parseContentRange(contentRange)
		if totalSize > 0 {
			return totalSize, true, nil
		}
	}

	// Trường hợp 200 OK: server bỏ qua Range header, chỉ hỗ trợ đơn luồng
	if resp.ContentLength > 0 {
		return resp.ContentLength, false, nil
	}

	return 0, false, nil
}

type chunkRange struct {
	start int64
	end   int64
}

// CalculateChunkRanges chia đều tổng dung lượng tệp thành các dải byte bắt đầu và kết thúc cho từng luồng tải.
func CalculateChunkRanges(totalSize int64, concurrency int) []chunkRange {
	if concurrency <= 1 || totalSize <= 0 {
		return []chunkRange{{start: 0, end: totalSize - 1}}
	}

	chunkSize := totalSize / int64(concurrency)
	ranges := make([]chunkRange, concurrency)
	for i := 0; i < concurrency; i++ {
		start := int64(i) * chunkSize
		end := start + chunkSize - 1
		if i == concurrency-1 {
			end = totalSize - 1
		}
		ranges[i] = chunkRange{start: start, end: end}
	}
	return ranges
}

// downloadSingleChunk tải một dải byte cụ thể qua HTTP Range và ghi trực tiếp vào tệp tại offset tương ứng.
func downloadSingleChunk(ctx context.Context, client *http.Client, targetURL string, file *os.File, start, end int64, reporter *multidownload.ProgressReporter, headers map[string]string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		return err
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", start, end))

	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusPartialContent && resp.StatusCode != http.StatusOK {
		return fmt.Errorf("chunk [%d-%d] returned HTTP %d", start, end, resp.StatusCode)
	}

	buf := make([]byte, BufferSize)
	offset := start
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, writeErr := file.WriteAt(buf[:n], offset); writeErr != nil {
				return writeErr
			}
			offset += int64(n)
			if reporter != nil {
				reporter.Add(int64(n))
			}
		}
		if readErr != nil {
			if readErr == io.EOF {
				break
			}
			return readErr
		}
	}
	return nil
}

// ExecuteMultiStreamDownload chia nhỏ tệp thành các dải byte song song và tải đồng thời vào đĩa.
func ExecuteMultiStreamDownload(ctx context.Context, client *http.Client, targetURL, partPath string, totalSize int64, concurrency int, reporter *multidownload.ProgressReporter, headers map[string]string) error {
	file, err := os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return fmt.Errorf("failed to open part file: %w", err)
	}
	defer file.Close()

	_ = file.Truncate(totalSize)

	ranges := CalculateChunkRanges(totalSize, concurrency)

	innerCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	var wg sync.WaitGroup
	errCh := make(chan error, concurrency)

	for _, r := range ranges {
		wg.Add(1)
		go func(cr chunkRange) {
			defer wg.Done()
			defer func() {
				if rec := recover(); rec != nil {
					cancel()
					select {
					case errCh <- fmt.Errorf("chunk [%d-%d] panic: %v", cr.start, cr.end, rec):
					default:
					}
				}
			}()
			if chunkErr := downloadSingleChunk(innerCtx, client, targetURL, file, cr.start, cr.end, reporter, headers); chunkErr != nil {
				cancel()
				select {
				case errCh <- chunkErr:
				default:
				}
			}
		}(r)
	}

	wg.Wait()
	close(errCh)

	if err, hasErr := <-errCh; hasErr && err != nil {
		return err
	}
	return nil
}

// ExecuteSingleStreamDownload tải tệp tuần tự đơn luồng khi máy chủ không hỗ trợ HTTP Range.
func ExecuteSingleStreamDownload(ctx context.Context, client *http.Client, targetURL, partPath string, reporter *multidownload.ProgressReporter, headers map[string]string) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		return err
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}

	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("server returned HTTP %d", resp.StatusCode)
	}

	file, err := os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return err
	}
	defer file.Close()

	buf := make([]byte, BufferSize)
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, writeErr := file.Write(buf[:n]); writeErr != nil {
				return writeErr
			}
			if reporter != nil {
				reporter.Add(int64(n))
			}
		}
		if readErr != nil {
			if readErr == io.EOF {
				break
			}
			return readErr
		}
	}
	return nil
}

// FinalizeDownloadedFile đổi tên tệp tạm .part thành tệp chính thức và xác minh kích thước.
func FinalizeDownloadedFile(partPath, finalPath string, expectedSize int64) error {
	info, err := os.Stat(partPath)
	if err != nil {
		return fmt.Errorf("temporary file not found after download: %w", err)
	}

	if expectedSize > 0 && info.Size() < expectedSize {
		return fmt.Errorf("downloaded file size (%d bytes) does not match expected (%d bytes)", info.Size(), expectedSize)
	}

	if err := os.Rename(partPath, finalPath); err != nil {
		return fmt.Errorf("failed to rename downloaded file: %w", err)
	}
	return nil
}

// recordJobState ghi an toàn cả tệp JSON trên đĩa và cập nhật pointer vào SQLite.
func recordJobState(meta JobMetadata, jsonPath string) {
	_ = WriteJobJSON(jsonPath, meta)
	_ = SyncJobIndex(meta, jsonPath)
}

// executeDownloadStream điều phối tải stream (đa luồng qua Range hoặc fallback đơn luồng) vào tệp tạm .part.
func executeDownloadStream(
	ctx context.Context,
	client *http.Client,
	targetURL, partPath string,
	totalSize int64,
	concurrency int,
	supportsRange bool,
	reporter *multidownload.ProgressReporter,
	headers map[string]string,
) (bool, int, error) {
	isMulti := supportsRange && totalSize >= MinChunkSize && concurrency > 1
	var downloadErr error
	if isMulti {
		downloadErr = ExecuteMultiStreamDownload(ctx, client, targetURL, partPath, totalSize, concurrency, reporter, headers)
	} else {
		downloadErr = ExecuteSingleStreamDownload(ctx, client, targetURL, partPath, reporter, headers)
	}
	activeStreams := 1
	if isMulti {
		activeStreams = concurrency
	}
	return isMulti, activeStreams, downloadErr
}

// DownloadArchive điều phối toàn bộ chu trình tải tệp nén v2:
// 1. Thăm dò tài nguyên & kiểm tra dung lượng ổ đĩa đích (CheckDriveCapacity)
// 2. Khởi tạo thư mục staging trên ổ đĩa đích (ResolveArchiveStaging)
// 3. Thực hiện tải stream đa luồng hoặc đơn luồng (executeDownloadStream)
// 4. Hoàn tất và đổi tên tệp (FinalizeDownloadedFile)
func DownloadArchive(ctx context.Context, opts DownloadArchiveOptions) (*DownloadResult, error) {
	if err := ValidateDownloadOptions(opts); err != nil {
		return nil, err
	}

	startTime := time.Now()
	client := opts.Client
	if client == nil {
		client = &http.Client{Timeout: 0}
	}

	concurrency := opts.Concurrency
	if concurrency <= 0 {
		concurrency = DefaultConcurrency
	} else if concurrency > MaxConcurrency {
		concurrency = MaxConcurrency
	}

	// Bước 1: Thăm dò tài nguyên nguồn & kiểm tra dung lượng ổ đĩa (Fail-fast trước khi can thiệp filesystem)
	totalSize, supportsRange, probeErr := ProbeRemoteResource(ctx, client, opts.URL, opts.Headers)
	if probeErr != nil {
		return nil, probeErr
	}

	if capErr := CheckDriveCapacity(opts.DriveID, totalSize); capErr != nil {
		return nil, capErr
	}

	// Bước 2: Khởi tạo thư mục staging trên ổ đĩa đích
	_, finalPath, err := ResolveArchiveStaging(opts.DriveID, opts.Source, opts.JobID, opts.Filename)
	if err != nil {
		return nil, err
	}
	partPath := finalPath + ".part"
	jsonPath := ResolveJobJSONPath(opts.DriveID, opts.JobID)

	nowSec := SafeNowTimestamp()
	meta := JobMetadata{
		JobID:      opts.JobID,
		Drive:      opts.DriveID,
		Source:     opts.Source,
		URL:        opts.URL,
		Filename:   opts.Filename,
		FilePath:   finalPath,
		PartPath:   partPath,
		TotalBytes: totalSize,
		Status:     "downloading",
		CreatedAt:  nowSec,
		UpdatedAt:  nowSec,
	}
	recordJobState(meta, jsonPath)

	reporter := multidownload.NewProgressReporter(0, 300*time.Millisecond, func(downloaded, total, speed int64) {
		meta.DownloadedBytes = downloaded
		meta.Speed = speed
		if opts.OnProgress != nil {
			opts.OnProgress(downloaded, total, speed)
		}
	})
	if totalSize > 0 {
		reporter.SetTotalBytes(totalSize)
	}

	// Bước 3: Thực hiện tải luồng dữ liệu (đa luồng qua HTTP Range hoặc đơn luồng)
	isMulti, activeStreams, downloadErr := executeDownloadStream(
		ctx, client, opts.URL, partPath, totalSize, concurrency, supportsRange, reporter, opts.Headers,
	)

	if downloadErr != nil {
		if ctx.Err() == context.Canceled {
			meta.Status = "cancelled"
			meta.ErrorReason = "Task cancelled by user"
			CleanStagingFiles(partPath)
		} else {
			meta.Status = "failed"
			meta.ErrorReason = downloadErr.Error()
		}
		meta.UpdatedAt = SafeNowTimestamp()
		meta.Speed = 0
		recordJobState(meta, jsonPath)
		return nil, downloadErr
	}

	reporter.Done()

	// Bước 4: Hoàn tất tệp đã tải và cập nhật trạng thái
	if err := FinalizeDownloadedFile(partPath, finalPath, totalSize); err != nil {
		meta.Status = "failed"
		meta.ErrorReason = err.Error()
		meta.UpdatedAt = SafeNowTimestamp()
		meta.Speed = 0
		recordJobState(meta, jsonPath)
		return nil, err
	}

	fileInfo, statErr := os.Stat(finalPath)
	downloadedSize := int64(0)
	if statErr == nil {
		downloadedSize = fileInfo.Size()
	}

	// Tải xong dữ liệu mạng vào staging -> chuyển ngay sang bước giải nén (extracting)
	meta.Status = "extracting"
	meta.DownloadedBytes = downloadedSize
	meta.Speed = 0
	meta.UpdatedAt = SafeNowTimestamp()
	recordJobState(meta, jsonPath)

	return &DownloadResult{
		JobID:       opts.JobID,
		DriveID:     opts.DriveID,
		FilePath:    finalPath,
		TotalBytes:  totalSize,
		Downloaded:  downloadedSize,
		MultiStream: isMulti,
		Streams:     activeStreams,
		Duration:    time.Since(startTime),
	}, nil
}

func parseContentRange(cr string) int64 {
	// Định dạng: bytes 0-0/12345678
	slashIdx := strings.LastIndex(cr, "/")
	if slashIdx == -1 || slashIdx >= len(cr)-1 {
		return 0
	}
	var total int64
	_, _ = fmt.Sscanf(cr[slashIdx+1:], "%d", &total)
	return total
}
