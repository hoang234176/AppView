package downloader

import (
	"context"
	"fmt"
	"sync"
	"time"

	"backend/metadata"
	v2utils "backend/v2/utils"
)

// ArchiveJobSnapshot biểu diễn trạng thái chụp nhanh của một tác vụ tải tệp nén v2.
type ArchiveJobSnapshot struct {
	JobID            string    `json:"jobId"`
	CanonicalID      string    `json:"canonicalJobId,omitempty"`
	DriveID          string    `json:"driveId"`
	URL              string    `json:"url"`
	Filename         string    `json:"filename"`
	Status           string    `json:"status"` // "downloading" | "downloaded" | "extracting" | "warning" | "completed" | "failed" | "cancelled"
	Progress         int       `json:"progress"`
	Speed            int64     `json:"speed"`
	Downloaded       int64     `json:"downloaded"`
	Total            int64     `json:"total"`
	ErrorReason      string    `json:"errorReason,omitempty"`
	ErrorCode        string    `json:"errorCode,omitempty"`
	PasswordRequired bool      `json:"passwordRequired,omitempty"`
	FilePath         string    `json:"filePath,omitempty"`
	CreatedAt        time.Time `json:"createdAt"`
	UpdatedAt        time.Time `json:"updatedAt"`
}

type activeJob struct {
	snapshot ArchiveJobSnapshot
	cancelFn context.CancelFunc
}

// extractQueue giới hạn tối đa 1 tác vụ giải nén cùng lúc để chống nghẽn I/O và nghẽn CPU.
// Các tác vụ tải xong khác sẽ giữ trạng thái "downloaded" trong hàng đợi chờ đến lượt.
var extractQueue = make(chan struct{}, 1)

// Registry quản lý tập trung trạng thái các tiến trình tải v2 trong bộ nhớ.
type Registry struct {
	mu   sync.RWMutex
	jobs map[string]*activeJob
}

var (
	defaultRegistry *Registry
	registryOnce    sync.Once
)

// GetRegistry trả về singleton instance của bộ quản lý tác vụ tải v2.
func GetRegistry() *Registry {
	registryOnce.Do(func() {
		defaultRegistry = &Registry{
			jobs: make(map[string]*activeJob),
		}
	})
	return defaultRegistry
}

// StartJob bắt đầu tải một tệp nén v2 trong nền goroutine và cập nhật snapshot tiến trình.
func (r *Registry) StartJob(opts DownloadArchiveOptions) error {
	if err := ValidateDownloadOptions(opts); err != nil {
		return err
	}

	r.mu.Lock()
	if _, exists := r.jobs[opts.JobID]; exists {
		r.mu.Unlock()
		return fmt.Errorf("task %s already exists", opts.JobID)
	}

	ctx, cancel := context.WithCancel(context.Background())
	now := time.Now()
	job := &activeJob{
		snapshot: ArchiveJobSnapshot{
			JobID:     opts.JobID,
			DriveID:   opts.DriveID,
			URL:       opts.URL,
			Filename:  opts.Filename,
			Status:    "downloading",
			CreatedAt: now,
			UpdatedAt: now,
		},
		cancelFn: cancel,
	}
	r.jobs[opts.JobID] = job
	r.mu.Unlock()

	// Gắn callback tiến trình để cập nhật snapshot real-time
	originalOnProgress := opts.OnProgress
	opts.OnProgress = func(downloaded, total, speed int64) {
		r.mu.Lock()
		if cur, ok := r.jobs[opts.JobID]; ok {
			cur.snapshot.Downloaded = downloaded
			cur.snapshot.Total = total
			cur.snapshot.Speed = speed
			if total > 0 {
				cur.snapshot.Progress = int((downloaded * 100) / total)
				if cur.snapshot.Progress > 100 {
					cur.snapshot.Progress = 100
				}
			}
			cur.snapshot.UpdatedAt = time.Now()
		}
		r.mu.Unlock()

		if originalOnProgress != nil {
			originalOnProgress(downloaded, total, speed)
		}
	}

	go func() {
		defer func() {
			if rec := recover(); rec != nil {
				r.mu.Lock()
				if cur, ok := r.jobs[opts.JobID]; ok {
					cur.snapshot.Status = "failed"
					cur.snapshot.ErrorReason = fmt.Sprintf("panic recovered: %v", rec)
					cur.snapshot.Speed = 0
					cur.snapshot.UpdatedAt = time.Now()
				}
				r.mu.Unlock()
			}
		}()

		res, err := DownloadArchive(ctx, opts)
		if err != nil {
			r.mu.Lock()
			if cur, ok := r.jobs[opts.JobID]; ok {
				cur.snapshot.UpdatedAt = time.Now()
				if ctx.Err() == context.Canceled {
					cur.snapshot.Status = "cancelled"
					cur.snapshot.ErrorReason = "Task cancelled by user"
				} else {
					cur.snapshot.Status = "failed"
					cur.snapshot.ErrorReason = err.Error()
				}
				cur.snapshot.Speed = 0
			}
			r.mu.Unlock()
			return
		}

		// Bước 1: Chuyển sang "downloaded" làm bước đệm ngay khi tải xong 100%
		r.mu.Lock()
		if cur, ok := r.jobs[opts.JobID]; ok {
			cur.snapshot.Status = "downloaded"
			cur.snapshot.Progress = 100
			cur.snapshot.Speed = 0
			cur.snapshot.FilePath = res.FilePath
			cur.snapshot.Downloaded = res.Downloaded
			cur.snapshot.Total = res.TotalBytes
			cur.snapshot.UpdatedAt = time.Now()
		}
		r.mu.Unlock()

		// Bước 2: Đệm nhẹ trong tích tắc (300ms) để UI chuyển tiếp trạng thái mượt mà
		select {
		case <-time.After(300 * time.Millisecond):
		case <-ctx.Done():
			return
		}

		// Bước 3: Đợi slot giải nén (nếu có file khác đang giải nén thì tiếp tục đợi ở trạng thái "downloaded")
		select {
		case extractQueue <- struct{}{}:
			defer func() { <-extractQueue }()
		case <-ctx.Done():
			return
		}

		// Bước 4: Đến lượt giải nén -> chuyển sang "extracting"
		r.mu.Lock()
		if cur, ok := r.jobs[opts.JobID]; ok {
			cur.snapshot.Status = "extracting"
			cur.snapshot.UpdatedAt = time.Now()
		}
		r.mu.Unlock()

		// Bước 5: Thực thi giải nén trực tiếp vào thư mục đích trên cùng ổ đĩa
		extractRes, extractErr := ExtractArchive(ctx, ExtractOptions{
			ArchivePath: res.FilePath,
			Password:    opts.Password,
		})

		r.mu.Lock()
		defer r.mu.Unlock()
		cur, ok := r.jobs[opts.JobID]
		if !ok {
			return
		}
		cur.snapshot.UpdatedAt = time.Now()

		if extractErr != nil {
			if ctx.Err() == context.Canceled {
				cur.snapshot.Status = "cancelled"
				cur.snapshot.ErrorReason = "Task cancelled by user"
				return
			}
			if extErr, isExtErr := extractErr.(*ExtractionError); isExtErr && (extErr.Code == "PASSWORD_REQUIRED" || extErr.Code == "WRONG_PASSWORD") {
				cur.snapshot.Status = "warning"
				cur.snapshot.ErrorCode = extErr.Code
				cur.snapshot.ErrorReason = extErr.Message
				cur.snapshot.PasswordRequired = true
				return
			}
			cur.snapshot.Status = "failed"
			cur.snapshot.ErrorReason = extractErr.Error()
			return
		}

		// Bước 6: Hoàn tất giải nén thành công 100% -> file nén gốc đã tự động được xóa
		cur.snapshot.Status = "completed"
		if extractRes != nil && extractRes.ExtractedDir != "" {
			cur.snapshot.FilePath = extractRes.ExtractedDir
		}
	}()

	return nil
}

// SetCanonicalID gán ParentJobID để liên kết tác vụ tải với ID Job gốc trên Coordinator.
func (r *Registry) SetCanonicalID(jobID, canonicalID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	job, ok := r.jobs[jobID]
	if !ok {
		return false
	}
	job.snapshot.CanonicalID = canonicalID
	return true
}

// RetryExtract thực hiện giải nén lại cho một tác vụ lưu trữ đang ở trạng thái warning hoặc downloaded với mật khẩu mới.
func (r *Registry) RetryExtract(jobID, password string) error {
	r.mu.Lock()
	job, ok := r.jobs[jobID]
	if !ok {
		r.mu.Unlock()
		return fmt.Errorf("job %s not found", jobID)
	}

	archivePath := job.snapshot.FilePath
	if archivePath == "" {
		r.mu.Unlock()
		return fmt.Errorf("archive path not found for job %s", jobID)
	}

	job.snapshot.Status = "extracting"
	job.snapshot.ErrorCode = ""
	job.snapshot.ErrorReason = ""
	job.snapshot.PasswordRequired = false
	job.snapshot.UpdatedAt = time.Now()
	r.mu.Unlock()

	go func() {
		select {
		case extractQueue <- struct{}{}:
			defer func() { <-extractQueue }()
		case <-context.Background().Done():
			return
		}

		extractRes, extractErr := ExtractArchive(context.Background(), ExtractOptions{
			ArchivePath: archivePath,
			Password:    password,
		})

		r.mu.Lock()
		defer r.mu.Unlock()
		cur, exists := r.jobs[jobID]
		if !exists {
			return
		}
		cur.snapshot.UpdatedAt = time.Now()

		if extractErr != nil {
			if extErr, isExtErr := extractErr.(*ExtractionError); isExtErr && (extErr.Code == "PASSWORD_REQUIRED" || extErr.Code == "WRONG_PASSWORD") {
				cur.snapshot.Status = "warning"
				cur.snapshot.ErrorCode = extErr.Code
				cur.snapshot.ErrorReason = extErr.Message
				cur.snapshot.PasswordRequired = true
				return
			}
			cur.snapshot.Status = "failed"
			cur.snapshot.ErrorReason = extractErr.Error()
			return
		}

		cur.snapshot.Status = "completed"
		if extractRes != nil && extractRes.ExtractedDir != "" {
			cur.snapshot.FilePath = extractRes.ExtractedDir
		}
	}()

	return nil
}

// CancelJob hủy tác vụ đang tải.
func (r *Registry) CancelJob(jobID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	job, ok := r.jobs[jobID]
	if !ok {
		// Fallback kiểm tra trong DB index nếu tác vụ đã tồn tại
		if idx, err := metadata.GetDownloadJobIndex(jobID); err == nil && idx != nil {
			_ = metadata.UpsertDownloadJobIndex(jobID, idx.Drive, "cancelled", idx.JSONPath)
			if meta, rErr := ReadJobJSON(idx.JSONPath); rErr == nil {
				meta.Status = "cancelled"
				meta.ErrorReason = "Task cancelled by user"
				CleanStagingFiles(meta.PartPath)
				_ = WriteJobJSON(idx.JSONPath, meta)
			}
			return true
		}
		return false
	}

	if job.cancelFn != nil {
		job.cancelFn()
	}
	job.snapshot.Status = "cancelled"
	job.snapshot.UpdatedAt = time.Now()
	return true
}

// GetSnapshot lấy thông tin chụp nhanh của một tác vụ cụ thể, có fallback đọc từ DB index + job.json.
func (r *Registry) GetSnapshot(jobID string) (ArchiveJobSnapshot, bool) {
	r.mu.RLock()
	job, ok := r.jobs[jobID]
	r.mu.RUnlock()

	if ok {
		return job.snapshot, true
	}

	// Fallback đọc từ DB index và job.json nếu process khởi động lại
	idx, err := metadata.GetDownloadJobIndex(jobID)
	if err == nil && idx != nil && idx.JSONPath != "" {
		meta, rErr := ReadJobJSON(idx.JSONPath)
		if rErr == nil {
			if meta.Status == "downloading" {
				meta.Status = "failed"
				meta.Speed = 0
				meta.ErrorReason = "Task interrupted by service restart"
				meta.UpdatedAt = SafeNowTimestamp()
				_ = WriteJobJSON(idx.JSONPath, meta)
				_ = metadata.UpsertDownloadJobIndex(meta.JobID, meta.Drive, "failed", idx.JSONPath)
			}
			progress := 0
			if meta.TotalBytes > 0 {
				progress = int((meta.DownloadedBytes * 100) / meta.TotalBytes)
				if progress > 100 {
					progress = 100
				}
			}
			return ArchiveJobSnapshot{
				JobID:       meta.JobID,
				DriveID:     meta.Drive,
				URL:         meta.URL,
				Filename:    meta.Filename,
				Status:      meta.Status,
				Progress:    progress,
				Speed:       meta.Speed,
				Downloaded:  meta.DownloadedBytes,
				Total:       meta.TotalBytes,
				ErrorReason: meta.ErrorReason,
				FilePath:    meta.FilePath,
				CreatedAt:   time.Unix(meta.CreatedAt, 0),
				UpdatedAt:   time.Unix(meta.UpdatedAt, 0),
			}, true
		}
	}

	return ArchiveJobSnapshot{}, false
}

// GetSnapshots trả về danh sách tất cả các tác vụ tải v2 đang quản lý,
// kết hợp cả tác vụ đang chạy trong bộ nhớ và các tác vụ đã lưu từ SQLite index DB.
// Tự động dọn dẹp các bản ghi mồ côi nếu file JSON bị người dùng xóa thủ công trên đĩa.
func (r *Registry) GetSnapshots() []ArchiveJobSnapshot {
	r.mu.RLock()
	defer r.mu.RUnlock()

	seen := make(map[string]struct{}, len(r.jobs))
	list := make([]ArchiveJobSnapshot, 0, len(r.jobs))
	for _, j := range r.jobs {
		seen[j.snapshot.JobID] = struct{}{}
		list = append(list, j.snapshot)
	}

	// Đọc danh sách từ SQLite index DB và tự động làm sạch (Self-Cleaning)
	indexes, err := metadata.ListDownloadJobIndexes()
	if err == nil && len(indexes) > 0 {
		validIndexes, _ := v2utils.PruneMissingRecords(
			indexes,
			func(idx *metadata.DownloadJobIndex) string {
				return idx.JSONPath
			},
			func(idx *metadata.DownloadJobIndex) error {
				return metadata.DeleteDownloadJobIndex(idx.JobID)
			},
		)

		for _, idx := range validIndexes {
			if _, exists := seen[idx.JobID]; exists {
				continue
			}
			meta, rErr := ReadJobJSON(idx.JSONPath)
			if rErr != nil {
				continue
			}

			progress := 0
			if meta.TotalBytes > 0 {
				progress = int((meta.DownloadedBytes * 100) / meta.TotalBytes)
				if progress > 100 {
					progress = 100
				}
			}

			// Tự động dọn dẹp trạng thái mồ côi (Startup Orphan Cleanup):
			// Nếu tác vụ từ đĩa mang trạng thái "downloading" nhưng không có trong r.jobs (không có goroutine nào đang chạy),
			// chứng tỏ tác vụ đã bị gián đoạn do khởi động lại service. Chuyển sang "failed" để không gây kẹt tiến trình trên UI.
			if meta.Status == "downloading" {
				meta.Status = "failed"
				meta.Speed = 0
				meta.ErrorReason = "Task interrupted by service restart"
				meta.UpdatedAt = SafeNowTimestamp()
				_ = WriteJobJSON(idx.JSONPath, meta)
				_ = metadata.UpsertDownloadJobIndex(meta.JobID, meta.Drive, "failed", idx.JSONPath)
			}

			seen[meta.JobID] = struct{}{}
			list = append(list, ArchiveJobSnapshot{
				JobID:       meta.JobID,
				DriveID:     meta.Drive,
				URL:         meta.URL,
				Filename:    meta.Filename,
				Status:      meta.Status,
				Progress:    progress,
				Speed:       meta.Speed,
				Downloaded:  meta.DownloadedBytes,
				Total:       meta.TotalBytes,
				ErrorReason: meta.ErrorReason,
				FilePath:    meta.FilePath,
				CreatedAt:   time.Unix(meta.CreatedAt, 0),
				UpdatedAt:   time.Unix(meta.UpdatedAt, 0),
			})
		}
	}

	return list
}
