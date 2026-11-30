package utils

import (
	"context"
	"fmt"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io"
	"mime"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"backend/configs"
	"backend/metadata"
	"backend/models"

	"github.com/disintegration/imaging"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/valyala/fasthttp"
	_ "golang.org/x/image/webp"
)

func ServeFileSafely(c *fiber.Ctx, fullPath string) error {
	// SendFile/FastHTTP FS internally re-parses the supplied filename as a URI.
	// A literal percent in a real filename is then mistaken for another escape
	// sequence. Stream the verified filesystem handle instead, so this function
	// never routes a local filename through URL parsing again.
	file, err := os.Open(fullPath)
	if err != nil {
		if os.IsNotExist(err) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Không tìm thấy tệp tin"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	info, err := file.Stat()
	if err != nil {
		_ = file.Close()
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	currentType := string(c.Response().Header.ContentType())
	if currentType == "" || strings.HasPrefix(currentType, "text/plain") || currentType == "application/octet-stream" {
		if contentType := mime.TypeByExtension(filepath.Ext(fullPath)); contentType != "" {
			c.Set(fiber.HeaderContentType, contentType)
		}
	}
	size := info.Size()
	c.Set(fiber.HeaderAcceptRanges, "bytes")
	c.Set(fiber.HeaderContentLength, strconv.FormatInt(size, 10))
	if c.Method() == fiber.MethodHead {
		_ = file.Close()
		return nil
	}
	if byteRange := c.Get(fiber.HeaderRange); byteRange != "" {
		start, end, rangeErr := fasthttp.ParseByteRange([]byte(byteRange), int(size))
		if rangeErr != nil {
			_ = file.Close()
			c.Status(fiber.StatusRequestedRangeNotSatisfiable)
			c.Set(fiber.HeaderContentRange, fmt.Sprintf("bytes */%d", size))
			return nil
		}
		length := int64(end - start + 1)
		c.Status(fiber.StatusPartialContent)
		c.Response().Header.SetContentRange(start, end, int(size))
		c.Set(fiber.HeaderContentLength, strconv.FormatInt(length, 10))
		c.Context().Response.SetBodyStream(fileSection{Reader: io.NewSectionReader(file, int64(start), length), Closer: file}, int(length))
		return nil
	}
	c.Context().Response.SetBodyStream(file, int(size))
	return nil
}

// fileSection closes the verified source file after fasthttp sends a range.
type fileSection struct {
	io.Reader
	io.Closer
}

func EncodePathSegments(rawPath string) string {
	cleanPath := strings.TrimPrefix(rawPath, "/")
	parts := strings.Split(cleanPath, "/")
	for i, part := range parts {
		parts[i] = url.PathEscape(part)
	}
	return strings.Join(parts, "/")
}

func sanitizeName(s string) string {
	s = strings.ReplaceAll(s, "+", " ")
	s = strings.ReplaceAll(s, "\u00a0", " ")
	s = strings.ToLower(strings.TrimSpace(s))
	var sb strings.Builder
	for _, r := range s {
		if r > 32 && r != 127 {
			sb.WriteRune(r)
		}
	}
	return sb.String()
}

// ResolveFilePath decodes an escaped URL path exactly once, segment by
// segment. Callers must pass the request's original escaped wildcard, not a
// framework-decoded route parameter. This preserves literal "%20" filenames
// (sent as %2520) while rejecting decoded traversal/separator segments.
func ResolveFilePath(rootPath string, escapedRelPath string) (string, string, error) {
	decodedRel, err := DecodeRelativePath(escapedRelPath)
	if err != nil {
		return "", "", err
	}

	fullPath := filepath.Join(rootPath, filepath.FromSlash(decodedRel))
	if _, err := os.Stat(fullPath); err == nil {
		return fullPath, decodedRel, nil
	}

	dirRel := filepath.Dir(decodedRel)
	fileName := filepath.Base(decodedRel)
	dirFull := filepath.Join(rootPath, dirRel)
	if entries, err := os.ReadDir(dirFull); err == nil {
		ext := filepath.Ext(fileName)
		baseWithoutExt := strings.TrimSuffix(fileName, ext)

		// 1. EqualFold match
		for _, entry := range entries {
			if strings.EqualFold(entry.Name(), fileName) {
				matchedRel := filepath.ToSlash(filepath.Join(dirRel, entry.Name()))
				return filepath.Join(rootPath, matchedRel), matchedRel, nil
			}
		}

		// 2. Sanitized match (handles spaces, +, CJK characters, emojis, special symbols)
		sanitizedTarget := sanitizeName(fileName)
		for _, entry := range entries {
			if !entry.IsDir() && sanitizeName(entry.Name()) == sanitizedTarget {
				matchedRel := filepath.ToSlash(filepath.Join(dirRel, entry.Name()))
				return filepath.Join(rootPath, matchedRel), matchedRel, nil
			}
		}

		// 3. Substring prefix match
		prefix := baseWithoutExt
		if len(prefix) > 20 {
			prefix = prefix[:20]
		}
		for _, entry := range entries {
			if !entry.IsDir() && strings.HasSuffix(strings.ToLower(entry.Name()), strings.ToLower(ext)) {
				if strings.Contains(strings.ToLower(entry.Name()), strings.ToLower(prefix)) {
					matchedRel := filepath.ToSlash(filepath.Join(dirRel, entry.Name()))
					return filepath.Join(rootPath, matchedRel), matchedRel, nil
				}
			}
		}
	}

	// 4. Fallback search on other configured drives if not found on rootPath
	for _, drive := range configs.STORAGE_DRIVES {
		if filepath.Clean(drive.Path) == filepath.Clean(rootPath) {
			continue
		}
		candPath := filepath.Join(drive.Path, filepath.FromSlash(decodedRel))
		if _, err := os.Stat(candPath); err == nil {
			return candPath, decodedRel, nil
		}
		candDir := filepath.Join(drive.Path, dirRel)
		if entries, err := os.ReadDir(candDir); err == nil {
			for _, entry := range entries {
				if strings.EqualFold(entry.Name(), fileName) {
					matchedRel := filepath.ToSlash(filepath.Join(dirRel, entry.Name()))
					return filepath.Join(drive.Path, matchedRel), matchedRel, nil
				}
			}
			sanitizedTarget := sanitizeName(fileName)
			for _, entry := range entries {
				if !entry.IsDir() && sanitizeName(entry.Name()) == sanitizedTarget {
					matchedRel := filepath.ToSlash(filepath.Join(dirRel, entry.Name()))
					return filepath.Join(drive.Path, matchedRel), matchedRel, nil
				}
			}
		}
	}

	return fullPath, decodedRel, nil
}

func DecodeRelativePath(escapedRelPath string) (string, error) {
	escapedRelPath = strings.TrimPrefix(escapedRelPath, "/")
	if escapedRelPath == "" {
		return "", fmt.Errorf("media path is required")
	}
	parts := strings.Split(escapedRelPath, "/")
	decodedParts := make([]string, 0, len(parts))
	for _, part := range parts {
		decoded, err := url.PathUnescape(part)
		if err != nil {
			return "", fmt.Errorf("invalid escaped path segment")
		}
		if decoded == "" || decoded == "." || decoded == ".." || strings.Contains(decoded, "/") {
			return "", fmt.Errorf("invalid media path segment")
		}
		decodedParts = append(decodedParts, decoded)
	}
	decoded := strings.Join(decodedParts, "/")
	clean := filepath.ToSlash(filepath.Clean(decoded))
	if clean == "." || clean == ".." || strings.HasPrefix(clean, "../") || filepath.IsAbs(clean) {
		return "", fmt.Errorf("invalid media path")
	}
	return clean, nil
}

var (
	pictureMetaCache = make(map[string]struct {
		Width   int
		Height  int
		ModTime time.Time
	})
	pictureMetaMu sync.RWMutex

	videoMetaCache = make(map[string]struct {
		Width   int
		Height  int
		ModTime time.Time
	})
	videoMetaMu sync.RWMutex
)

func IsImageFile(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return ext == ".jpg" || ext == ".jpeg" || ext == ".png" || ext == ".gif" || ext == ".webp" || ext == ".heic"
}

func IsVideoFile(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return ext == ".mp4" || ext == ".mkv" || ext == ".mov" || ext == ".avi" || ext == ".webm" || ext == ".m4v" || ext == ".flv" || ext == ".ts"
}

func GetImageDimensions(fullPath string, modTime time.Time) (int, int) {
	pictureMetaMu.RLock()
	if cached, ok := pictureMetaCache[fullPath]; ok && cached.ModTime.Equal(modTime) {
		pictureMetaMu.RUnlock()
		return cached.Width, cached.Height
	}
	pictureMetaMu.RUnlock()

	file, err := os.Open(fullPath)
	if err != nil {
		return 0, 0
	}
	defer file.Close()

	cfg, _, err := image.DecodeConfig(file)
	if err != nil {
		return 0, 0
	}

	pictureMetaMu.Lock()
	pictureMetaCache[fullPath] = struct {
		Width   int
		Height  int
		ModTime time.Time
	}{Width: cfg.Width, Height: cfg.Height, ModTime: modTime}
	pictureMetaMu.Unlock()

	return cfg.Width, cfg.Height
}

var ffmpegSemaphore = make(chan struct{}, 2)

// AcquireFFmpeg blocks until a slot is available to execute an FFmpeg command,
// or returns an error if ctx is cancelled. The caller MUST invoke the returned release function.
func AcquireFFmpeg(ctx context.Context) (func(), error) {
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case ffmpegSemaphore <- struct{}{}:
		var once sync.Once
		return func() {
			once.Do(func() {
				<-ffmpegSemaphore
			})
		}, nil
	}
}


var videoDimensionRegex = regexp.MustCompile(`(?i)Video:[^\n]*?,\s*(\d{2,5})x(\d{2,5})`)

func parseDimensionsFromFFmpegOutput(output string) (int, int) {
	m := videoDimensionRegex.FindStringSubmatch(output)
	if len(m) == 3 {
		w, errW := strconv.Atoi(m[1])
		h, errH := strconv.Atoi(m[2])
		if errW == nil && errH == nil && w > 0 && h > 0 {
			return w, h
		}
	}
	return 0, 0
}

func GetVideoDimensions(fullPath string, modTime time.Time) (int, int) {
	if modTime.IsZero() {
		if fi, err := os.Stat(fullPath); err == nil {
			modTime = fi.ModTime()
		}
	}

	videoMetaMu.RLock()
	if cached, ok := videoMetaCache[fullPath]; ok && cached.ModTime.Equal(modTime) {
		videoMetaMu.RUnlock()
		return cached.Width, cached.Height
	}
	videoMetaMu.RUnlock()

	ffmpegSemaphore <- struct{}{}
	defer func() { <-ffmpegSemaphore }()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=s=x:p=0", fullPath)
	out, err := cmd.Output()
	if err == nil {
		str := strings.TrimSpace(string(out))
		parts := strings.Split(str, "x")
		if len(parts) == 2 {
			w, errW := strconv.Atoi(parts[0])
			h, errH := strconv.Atoi(parts[1])
			if errW == nil && errH == nil && w > 0 && h > 0 {
				videoMetaMu.Lock()
				videoMetaCache[fullPath] = struct {
					Width   int
					Height  int
					ModTime time.Time
				}{Width: w, Height: h, ModTime: modTime}
				videoMetaMu.Unlock()

				return w, h
			}
		}
	}

	// Fallback: parse ffmpeg -i output if ffprobe is absent or fails
	ffmpegCmd, _ := EnsureTool(ctx, ToolFFmpeg)
	if ffmpegCmd == "" {
		ffmpegCmd = "ffmpeg"
	}
	cmdFF := exec.CommandContext(ctx, ffmpegCmd, "-i", fullPath)
	outFF, _ := cmdFF.CombinedOutput()
	if w, h := parseDimensionsFromFFmpegOutput(string(outFF)); w > 0 && h > 0 {
		videoMetaMu.Lock()
		videoMetaCache[fullPath] = struct {
			Width   int
			Height  int
			ModTime time.Time
		}{Width: w, Height: h, ModTime: modTime}
		videoMetaMu.Unlock()

		return w, h
	}

	return 0, 0
}

var (
	pictureThumbSemaphore = make(chan struct{}, 4)
	thumbLocksMu          sync.Mutex
	thumbLocks            = make(map[string]*thumbLockEntry)
)

type thumbLockEntry struct {
	wg  sync.WaitGroup
	err error
}

func fileEmpty(p string) bool {
	fi, err := os.Stat(p)
	return err != nil || fi.Size() == 0
}

// EnsureThumbnail verifies if a thumbnail exists and has valid size > 0.
// If absent or corrupted (size == 0), it generates it atomically with in-flight deduplication.
func EnsureThumbnail(srcPath string, thumbPath string) error {
	if fi, statErr := os.Stat(thumbPath); statErr == nil {
		if fi.Size() > 0 {
			return nil
		}
		// Stale 0-byte file from previous crash/interruption: remove it
		_ = os.Remove(thumbPath)
	}

	thumbLocksMu.Lock()
	if entry, ok := thumbLocks[thumbPath]; ok {
		thumbLocksMu.Unlock()
		entry.wg.Wait()
		if fi, statErr := os.Stat(thumbPath); statErr == nil && fi.Size() > 0 {
			return nil
		}
		return entry.err
	}

	entry := &thumbLockEntry{}
	entry.wg.Add(1)
	thumbLocks[thumbPath] = entry
	thumbLocksMu.Unlock()

	defer func() {
		thumbLocksMu.Lock()
		delete(thumbLocks, thumbPath)
		thumbLocksMu.Unlock()
		entry.wg.Done()
	}()

	entry.err = GenerateThumbnail(srcPath, thumbPath)
	return entry.err
}

func GenerateVideoThumbnail(srcPath string, thumbPath string) error {
	dir := filepath.Dir(thumbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	drive := configs.FindDriveForPath(srcPath)
	relPath, _ := filepath.Rel(drive.Path, srcPath)
	cleanRel := filepath.ToSlash(relPath)

	if fi, statErr := os.Stat(thumbPath); statErr == nil && fi.Size() > 0 {
		w, h := GetVideoDimensions(srcPath, fi.ModTime())
		_ = metadata.UpdateThumbStatus(drive.ID, cleanRel, true, w, h)
		return nil
	}

	ffmpegCmd, err := EnsureTool(context.Background(), ToolFFmpeg)
	if err != nil {
		LogError("[THUMBNAIL] Lỗi tạo video thumbnail cho %s: %v", srcPath, err)
		return err
	}

	tmpPath := fmt.Sprintf("%s.tmp-%d-%s.jpg", thumbPath, time.Now().UnixNano(), uuid.NewString()[:8])
	defer os.Remove(tmpPath)

	var lastErr error
	var lastOutput []byte

	runFFmpeg := func() error {
		ffmpegSemaphore <- struct{}{}
		defer func() { <-ffmpegSemaphore }()

		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		cmd := exec.CommandContext(ctx, ffmpegCmd, "-y", "-ss", "00:00:01", "-i", srcPath, "-vframes", "1", "-f", "image2", "-update", "1", "-q:v", "3", "-vf", "scale='min(400,iw)':-1", tmpPath)
		out, err := cmd.CombinedOutput()
		cancel()
		lastErr = err
		lastOutput = out

		if err != nil || fileEmpty(tmpPath) {
			_ = os.Remove(tmpPath)
			ctx0, cancel0 := context.WithTimeout(context.Background(), 8*time.Second)
			cmd0 := exec.CommandContext(ctx0, ffmpegCmd, "-y", "-ss", "00:00:00", "-i", srcPath, "-vframes", "1", "-f", "image2", "-update", "1", "-q:v", "3", "-vf", "scale='min(400,iw)':-1", tmpPath)
			out0, err0 := cmd0.CombinedOutput()
			cancel0()
			lastErr = err0
			lastOutput = out0
			return err0
		}
		return nil
	}

	_ = runFFmpeg()

	if fi, statErr := os.Stat(tmpPath); statErr == nil && fi.Size() > 0 {
		if renameErr := os.Rename(tmpPath, thumbPath); renameErr != nil {
			LogError("[THUMBNAIL] Lỗi đổi tên file thumbnail tạm cho %s: %v", srcPath, renameErr)
			return renameErr
		}
		LogInfo("[THUMBNAIL] Đã tạo video thumbnail thành công: %s", thumbPath)
		w, h := GetVideoDimensions(srcPath, fi.ModTime())
		_ = metadata.UpdateThumbStatus(drive.ID, cleanRel, true, w, h)
		return nil
	}

	trimmedOut := strings.TrimSpace(string(lastOutput))
	if len(trimmedOut) > 200 {
		trimmedOut = trimmedOut[len(trimmedOut)-200:]
	}
	if lastErr != nil {
		LogError("[THUMBNAIL] Lỗi tạo video thumbnail cho %s: %v (chi tiết: %s)", srcPath, lastErr, trimmedOut)
	} else {
		LogError("[THUMBNAIL] Lỗi tạo video thumbnail cho %s: file tạo ra bị rỗng", srcPath)
	}
	return os.ErrNotExist
}

func GenerateThumbnail(srcPath string, thumbPath string) error {
	dir := filepath.Dir(thumbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}

	if IsVideoFile(srcPath) {
		return GenerateVideoThumbnail(srcPath, thumbPath)
	}

	pictureThumbSemaphore <- struct{}{}
	defer func() { <-pictureThumbSemaphore }()

	srcImg, err := imaging.Open(srcPath)
	if err != nil {
		LogError("[THUMBNAIL] Không thể mở ảnh: %s (%v)", srcPath, err)
		return err
	}

	origBounds := srcImg.Bounds()
	origW, origH := origBounds.Dx(), origBounds.Dy()

	thumbImg := imaging.Fit(srcImg, 400, 400, imaging.Lanczos)

	// Atomic write: write to temp file on same folder, then rename
	tmpPath := fmt.Sprintf("%s.tmp-%d-%s.jpg", thumbPath, time.Now().UnixNano(), uuid.NewString()[:8])
	defer os.Remove(tmpPath)

	out, err := os.Create(tmpPath)
	if err != nil {
		LogError("[THUMBNAIL] Không thể tạo tệp thumbnail tạm: %s (%v)", tmpPath, err)
		return err
	}

	encodeErr := jpeg.Encode(out, thumbImg, &jpeg.Options{Quality: 75})
	closeErr := out.Close()
	if encodeErr != nil {
		LogError("[THUMBNAIL] Lỗi encode JPEG: %s (%v)", tmpPath, encodeErr)
		return encodeErr
	}
	if closeErr != nil {
		return closeErr
	}

	if fi, statErr := os.Stat(tmpPath); statErr != nil || fi.Size() == 0 {
		return fmt.Errorf("tệp thumbnail tạm rỗng hoặc không hợp lệ")
	}

	if err := os.Rename(tmpPath, thumbPath); err != nil {
		LogError("[THUMBNAIL] Không thể hoàn tất đổi tên thumbnail: %s (%v)", thumbPath, err)
		return err
	}

	LogInfo("[THUMBNAIL] Đã tạo thumbnail ảnh thành công: %s", thumbPath)

	drive := configs.FindDriveForPath(srcPath)
	if relPath, relErr := filepath.Rel(drive.Path, srcPath); relErr == nil {
		_ = metadata.UpdateThumbStatus(drive.ID, filepath.ToSlash(relPath), true, origW, origH)
	}

	return nil
}

func GetSubFolders(baseDir string, targetRelPath string) ([]*models.FolderItem, error) {
	fullPath := filepath.Join(baseDir, targetRelPath)
	LogInfo("[STORAGE SERVICE] Đọc danh sách thư mục con tại: %s", fullPath)
	entries, err := os.ReadDir(fullPath)
	if err != nil {
		LogError("[STORAGE SERVICE] Lỗi đọc thư mục %s: %v", fullPath, err)
		return nil, err
	}

	var folders []*models.FolderItem
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") || strings.HasPrefix(entry.Name(), "$") {
			continue
		}
		itemRelPath := filepath.ToSlash(filepath.Join(targetRelPath, entry.Name()))
		var modTime time.Time
		if info, err := entry.Info(); err == nil {
			modTime = info.ModTime()
		}
		folders = append(folders, &models.FolderItem{
			Name:    entry.Name(),
			Path:    itemRelPath,
			Type:    "folder",
			ModTime: modTime,
		})
	}
	LogInfo("[STORAGE SERVICE] Tìm thấy %d thư mục con tại %s", len(folders), targetRelPath)
	return folders, nil
}

// ScanFolderMediaInfo scans the directory to retrieve up to maxPreviews preview paths.
// It stops early as soon as maxPreviews preview files are found.
// It checks only immediate media files in this folder (depth=1) without recursing into subdirectories.
func ScanFolderMediaInfo(fullDir string, relPrefix string, maxPreviews int) (previews []string, pictureCount int, videoCount int) {
	entries, err := os.ReadDir(fullDir)
	if err != nil {
		return nil, 0, 0
	}

	for _, entry := range entries {
		if entry.IsDir() || strings.HasPrefix(entry.Name(), ".") || strings.HasPrefix(entry.Name(), "$") {
			continue
		}
		if IsImageFile(entry.Name()) || IsVideoFile(entry.Name()) {
			itemRelPath := filepath.ToSlash(filepath.Join(relPrefix, entry.Name()))
			previews = append(previews, itemRelPath)
			if len(previews) >= maxPreviews {
				break
			}
		}
	}

	return previews, 0, 0
}

// ScanFolderPreviewImages scans the immediate folder directory for up to maxCount media files (images or videos)
func ScanFolderPreviewImages(fullDir string, relPrefix string, maxCount int) []string {
	previews, _, _ := ScanFolderMediaInfo(fullDir, relPrefix, maxCount)
	return previews
}

// PopulateFolderPreviews enriches FolderItem list with preview thumbnail URLs using SQLite cache
func PopulateFolderPreviews(drive, baseDir string, folders []*models.FolderItem, baseURL string) {
	if len(folders) == 0 {
		return
	}

	paths := make([]string, len(folders))
	for i, f := range folders {
		paths[i] = f.Path
	}

	metaMap, err := metadata.GetFoldersMetadataBatch(drive, paths)
	if err != nil {
		LogWarning("[METADATA] Lỗi truy vấn folder metadata batch: %v", err)
		metaMap = make(map[string]*metadata.FolderMeta)
	}

	for _, f := range folders {
		var previewPaths []string
		cleanPath := filepath.ToSlash(filepath.Clean(f.Path))
		if cleanPath == "." {
			cleanPath = ""
		}

		meta, found := metaMap[cleanPath]
		isCacheValid := false

		if found && meta != nil && meta.ScannedCounts {
			if len(meta.Previews) > 0 {
				allExist := true
				for _, p := range meta.Previews {
					pDir := filepath.ToSlash(filepath.Dir(p))
					if pDir == "." {
						pDir = ""
					}
					if pDir != cleanPath {
						allExist = false
						break
					}
					fullFilePath := filepath.Join(baseDir, filepath.FromSlash(p))
					if fi, err := os.Stat(fullFilePath); err != nil || fi.IsDir() {
						allExist = false
						break
					}
				}
				if allExist {
					previewPaths = meta.Previews
					isCacheValid = true
				}
			} else if !meta.HasImages {
				// Xác thực nhanh xem thư mục có thật sự không có ảnh/video nào không
				scanPreviews, _, _ := ScanFolderMediaInfo(filepath.Join(baseDir, f.Path), f.Path, 2)
				if len(scanPreviews) == 0 {
					previewPaths = []string{}
					isCacheValid = true
				}
			}
		}

		if !isCacheValid {
			// Not cached, empty, or cached files were deleted: rescan to find valid previews
			previewPaths, _, _ = ScanFolderMediaInfo(filepath.Join(baseDir, f.Path), f.Path, 2)
			hasImages := len(previewPaths) > 0

			_ = metadata.UpsertFolderMeta(&metadata.FolderMeta{
				Drive:        drive,
				Folder:       cleanPath,
				HasImages:    hasImages,
				Previews:     previewPaths,
				UpdatedAt:    time.Now(),
			})
		}

		if len(previewPaths) > 0 {
			f.Previews = make([]string, len(previewPaths))
			for i, p := range previewPaths {
				encodedPath := EncodePathSegments(p)
				f.Previews[i] = fmt.Sprintf("%s/api/v1/thumbnails/%s/%s", baseURL, drive, encodedPath)
			}
		} else {
			f.Previews = []string{}
		}
	}
}


func CreateSubFolder(baseDir string, targetRelPath string, newFolderName string) (*models.FolderItem, error) {
	parentPath := filepath.Join(baseDir, targetRelPath)
	fullPath := filepath.Join(parentPath, newFolderName)

	rel, err := filepath.Rel(baseDir, fullPath)
	if err != nil || strings.HasPrefix(rel, "..") {
		LogError("[STORAGE SERVICE] Đường dẫn không hợp lệ để tạo thư mục: %s", fullPath)
		return nil, os.ErrPermission
	}

	if _, err := os.Stat(fullPath); err == nil {
		LogWarning("[STORAGE SERVICE] Thư mục đã tồn tại: %s", fullPath)
		return nil, os.ErrExist
	}

	if err := os.MkdirAll(fullPath, 0755); err != nil {
		LogError("[STORAGE SERVICE] Không thể tạo thư mục %s: %v", fullPath, err)
		return nil, err
	}

	LogInfo("[STORAGE SERVICE] Đã tạo thư mục thành công: %s", rel)
	return &models.FolderItem{
		Name: newFolderName,
		Path: filepath.ToSlash(rel),
		Type: "folder",
	}, nil
}

func RenameSubFolder(baseDir string, targetRelPath string, newName string) (*models.FolderItem, error) {
	oldFullPath := filepath.Join(baseDir, targetRelPath)
	parentDir := filepath.Dir(oldFullPath)
	newFullPath := filepath.Join(parentDir, newName)

	LogInfo("[STORAGE SERVICE] Đổi tên thư mục từ %s -> %s", oldFullPath, newFullPath)
	if err := os.Rename(oldFullPath, newFullPath); err != nil {
		LogError("[STORAGE SERVICE] Lỗi đổi tên thư mục: %v", err)
		return nil, err
	}

	newRelPath, _ := filepath.Rel(baseDir, newFullPath)
	drive := configs.FindDriveForPath(baseDir)
	_ = metadata.RenameFolderMetadata(drive.ID, targetRelPath, newRelPath)

	// Move thumbnail directory as well
	oldThumbDir := filepath.Join(baseDir, ".thumbnails", filepath.FromSlash(targetRelPath))
	newThumbDir := filepath.Join(baseDir, ".thumbnails", filepath.FromSlash(newRelPath))
	if _, statErr := os.Stat(oldThumbDir); statErr == nil {
		_ = os.MkdirAll(filepath.Dir(newThumbDir), 0755)
		_ = os.Rename(oldThumbDir, newThumbDir)
	}

	return &models.FolderItem{
		Name: newName,
		Path: filepath.ToSlash(newRelPath),
		Type: "folder",
	}, nil
}

// ---------------------------------------------------------------------------
// Helpers: Safe Path Validation & Thumbnail Purging (Rule 16 Decomposition)
// ---------------------------------------------------------------------------

// ValidateSafePath kiểm tra tính hợp lệ và chống path traversal cho đường dẫn thao tác
func ValidateSafePath(baseDir, targetRelPath string) (string, error) {
	fullPath := filepath.Join(baseDir, targetRelPath)
	rel, err := filepath.Rel(baseDir, fullPath)
	if err != nil || strings.HasPrefix(rel, "..") || rel == "." || rel == "" {
		LogError("[STORAGE SERVICE] Từ chối thao tác trên thư mục gốc hoặc ngoài phạm vi: %s", fullPath)
		return "", os.ErrPermission
	}
	return fullPath, nil
}

// ValidateDirectoryTarget kiểm tra sự tồn tại và xác nhận đường dẫn mục tiêu là thư mục
func ValidateDirectoryTarget(fullPath string) error {
	fi, err := os.Stat(fullPath)
	if err != nil {
		if os.IsNotExist(err) {
			LogError("[STORAGE SERVICE] Thư mục không tồn tại: %s", fullPath)
			return os.ErrNotExist
		}
		return err
	}
	if !fi.IsDir() {
		LogError("[STORAGE SERVICE] Đường dẫn không phải là thư mục: %s", fullPath)
		return os.ErrInvalid
	}
	return nil
}

// PurgeFolderThumbnailCache xóa toàn bộ các thư mục cache thumbnail liên quan đến thư mục
func PurgeFolderThumbnailCache(baseDir, targetRelPath string) {
	_ = os.RemoveAll(filepath.Join(baseDir, ".thumbnails", targetRelPath))
	_ = os.RemoveAll(filepath.Join(baseDir, ".cache_thumbnail", targetRelPath))
	_ = os.RemoveAll(filepath.Join(baseDir, ".thumbnail", targetRelPath))
}

// PurgeFileThumbnailCache xóa các file cache thumbnail riêng lẻ của tệp ảnh/video
func PurgeFileThumbnailCache(baseDir, fullPath, targetRelPath string) {
	_ = os.Remove(filepath.Join(baseDir, ".thumbnails", targetRelPath+".jpg"))
	_ = os.Remove(filepath.Join(baseDir, ".cache_thumbnail", targetRelPath+".jpg"))
	_ = os.Remove(filepath.Join(baseDir, ".thumbnail", targetRelPath+".jpg"))

	dirPath := filepath.Dir(fullPath)
	fileName := filepath.Base(fullPath)
	_ = os.Remove(filepath.Join(dirPath, ".cache_thumbnail", fileName+".jpg"))
	_ = os.Remove(filepath.Join(dirPath, ".thumbnail", fileName+".jpg"))
	_ = os.Remove(filepath.Join(dirPath, ".thumbnails", fileName+".jpg"))
}

func DeleteSubFolder(baseDir string, targetRelPath string) error {
	fullPath, err := ValidateSafePath(baseDir, targetRelPath)
	if err != nil {
		return err
	}
	if err := ValidateDirectoryTarget(fullPath); err != nil {
		return err
	}

	LogInfo("[STORAGE SERVICE] Đang xóa thư mục: %s (Đường dẫn tuyệt đối: %s)", targetRelPath, fullPath)
	if err := os.RemoveAll(fullPath); err != nil {
		LogError("[STORAGE SERVICE] Lỗi xóa thư mục %s: %v", fullPath, err)
		return err
	}

	drive := configs.FindDriveForPath(baseDir)
	_ = metadata.DeleteFolderMetadata(drive.ID, targetRelPath)
	PurgeFolderThumbnailCache(baseDir, targetRelPath)

	LogInfo("[STORAGE SERVICE] Đã xóa thư mục thành công: %s", targetRelPath)
	return nil
}

func DeleteFile(baseDir string, targetRelPath string) error {
	fullPath, err := ValidateSafePath(baseDir, targetRelPath)
	if err != nil {
		return err
	}

	LogInfo("[STORAGE SERVICE] Đang xóa tệp: %s (Đường dẫn tuyệt đối: %s)", targetRelPath, fullPath)
	if err := os.Remove(fullPath); err != nil {
		LogError("[STORAGE SERVICE] Lỗi xóa tệp %s: %v", fullPath, err)
		return err
	}

	drive := configs.FindDriveForPath(baseDir)
	_ = metadata.DeleteItemMetadata(drive.ID, targetRelPath)

	parentFolder := filepath.ToSlash(filepath.Dir(targetRelPath))
	if parentFolder == "." {
		parentFolder = ""
	}
	_ = metadata.InvalidateFolderMeta(drive.ID, parentFolder)
	PurgeFileThumbnailCache(baseDir, fullPath, targetRelPath)

	LogInfo("[STORAGE SERVICE] Đã xóa tệp thành công: %s", targetRelPath)
	return nil
}

func GetFolderTree(currentFullPath string, relPath string) ([]*models.FolderNode, error) {
	return GetFolderTreeWithDepth(currentFullPath, relPath, 0, 4)
}

func GetFolderTreeWithDepth(currentFullPath string, relPath string, currentDepth int, maxDepth int) ([]*models.FolderNode, error) {
	if currentDepth >= maxDepth {
		return nil, nil
	}

	entries, err := os.ReadDir(currentFullPath)
	if err != nil {
		return nil, err
	}

	sort.Slice(entries, func(i, j int) bool {
		return strings.ToLower(entries[i].Name()) < strings.ToLower(entries[j].Name())
	})

	var nodes []*models.FolderNode

	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		name := entry.Name()
		nameLower := strings.ToLower(name)
		if strings.HasPrefix(name, ".") || strings.HasPrefix(name, "$") ||
			nameLower == "node_modules" || nameLower == ".cache" ||
			nameLower == ".thumbnails" || nameLower == ".git" ||
			nameLower == "$recycle.bin" {
			continue
		}

		itemRelPath := filepath.ToSlash(filepath.Join(relPath, name))
		itemFullPath := filepath.Join(currentFullPath, name)

		children, _ := GetFolderTreeWithDepth(itemFullPath, itemRelPath, currentDepth+1, maxDepth)

		nodes = append(nodes, &models.FolderNode{
			Type:     "folder",
			Name:     name,
			Path:     itemRelPath,
			Children: children,
		})
	}

	return nodes, nil
}

func GetPicturesInFolder(baseDir string, targetRelPath string) ([]*models.PictureItem, error) {
	fullPath := filepath.Join(baseDir, targetRelPath)
	entries, err := os.ReadDir(fullPath)
	if err != nil {
		return nil, err
	}

	drive := configs.FindDriveForPath(baseDir)
	cachedMap, _ := metadata.GetFolderMetadata(drive.ID, targetRelPath)

	var pictures []*models.PictureItem
	for _, entry := range entries {
		if entry.IsDir() || strings.HasPrefix(entry.Name(), ".") || !IsImageFile(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		itemRelPath := filepath.ToSlash(filepath.Join(targetRelPath, entry.Name()))

		w, h := 0, 0
		if cached, ok := cachedMap[itemRelPath]; ok && cached.ModTime == info.ModTime().Unix() {
			w = cached.Width
			h = cached.Height
		} else {
			// Fast-path: do not block directory listing. Check in-memory cache if available.
			pictureMetaMu.RLock()
			itemFullPath := filepath.Join(baseDir, itemRelPath)
			if memCached, ok := pictureMetaCache[itemFullPath]; ok && memCached.ModTime.Equal(info.ModTime()) {
				w = memCached.Width
				h = memCached.Height
			}
			pictureMetaMu.RUnlock()

			// Async/lazy store basic info in metadata DB if missing
			if cached == nil {
				go func(p string, s int64, mt int64) {
					_ = metadata.UpsertMetadata(&metadata.MediaMeta{
						Drive:     drive.ID,
						Path:      p,
						Folder:    targetRelPath,
						MediaType: "picture",
						Size:      s,
						ModTime:   mt,
					})
				}(itemRelPath, info.Size(), info.ModTime().Unix())
			}
		}

		pictures = append(pictures, &models.PictureItem{
			Type:      "picture",
			Name:      entry.Name(),
			Path:      itemRelPath,
			Size:      info.Size(),
			ModTime:   info.ModTime(),
			Width:     w,
			Height:    h,
			Extension: strings.TrimPrefix(filepath.Ext(entry.Name()), "."),
		})
	}
	LogInfo("[STORAGE SERVICE] Tìm thấy %d ảnh tại %s", len(pictures), targetRelPath)
	return pictures, nil
}

func GetVideosInFolder(baseDir string, targetRelPath string) ([]*models.VideoItem, error) {
	fullPath := filepath.Join(baseDir, targetRelPath)
	entries, err := os.ReadDir(fullPath)
	if err != nil {
		return nil, err
	}

	drive := configs.FindDriveForPath(baseDir)
	cachedMap, _ := metadata.GetFolderMetadata(drive.ID, targetRelPath)

	var videos []*models.VideoItem
	for _, entry := range entries {
		if entry.IsDir() || strings.HasPrefix(entry.Name(), ".") || !IsVideoFile(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		itemRelPath := filepath.ToSlash(filepath.Join(targetRelPath, entry.Name()))

		w, h := 0, 0
		if cached, ok := cachedMap[itemRelPath]; ok && cached.ModTime == info.ModTime().Unix() {
			w = cached.Width
			h = cached.Height
		} else {
			// Fast-path: do not block directory listing with ffprobe! If in memory cache, use it.
			videoMetaMu.RLock()
			itemFullPath := filepath.Join(baseDir, itemRelPath)
			if memCached, ok := videoMetaCache[itemFullPath]; ok && memCached.ModTime.Equal(info.ModTime()) {
				w = memCached.Width
				h = memCached.Height
			}
			videoMetaMu.RUnlock()

			// Async/lazy store basic info in metadata DB if missing
			if cached == nil {
				go func(p string, s int64, mt int64) {
					_ = metadata.UpsertMetadata(&metadata.MediaMeta{
						Drive:     drive.ID,
						Path:      p,
						Folder:    targetRelPath,
						MediaType: "video",
						Size:      s,
						ModTime:   mt,
					})
				}(itemRelPath, info.Size(), info.ModTime().Unix())
			}
		}

		resolution := ""
		if w > 0 && h > 0 {
			resolution = fmt.Sprintf("%dx%d", w, h)
		}

		videos = append(videos, &models.VideoItem{
			Type:       "video",
			Name:       entry.Name(),
			Path:       itemRelPath,
			Size:       info.Size(),
			ModTime:    info.ModTime(),
			Width:      w,
			Height:     h,
			Resolution: resolution,
			Extension:  strings.TrimPrefix(filepath.Ext(entry.Name()), "."),
		})
	}
	LogInfo("[STORAGE SERVICE] Tìm thấy %d video tại %s", len(videos), targetRelPath)
	return videos, nil
}

func MoveItem(rootPath string, srcRel string, destRel string) error {
	srcClean := filepath.Clean(srcRel)
	destClean := filepath.Clean(destRel)

	srcFull := filepath.Join(rootPath, srcClean)

	destFolder := filepath.Join(rootPath, destClean)
	if destClean == "." || destClean == "/" || destClean == "" {
		destFolder = filepath.Clean(rootPath)
	}

	fileName := filepath.Base(srcFull)
	destFull := filepath.Join(destFolder, fileName)

	if srcFull == destFull {
		return nil
	}

	LogInfo("[STORAGE SERVICE] Di chuyển phần tử: %s -> %s", srcFull, destFull)
	if err := os.MkdirAll(destFolder, 0755); err != nil {
		LogError("[STORAGE SERVICE] Không thể tạo thư mục đích %s: %v", destFolder, err)
		return err
	}

	if err := os.Rename(srcFull, destFull); err != nil {
		LogError("[STORAGE SERVICE] Lỗi di chuyển %s -> %s: %v", srcFull, destFull, err)
		return err
	}

	newPath := filepath.ToSlash(filepath.Join(destClean, fileName))
	drive := configs.FindDriveForPath(rootPath)
	_ = metadata.MoveItemMetadata(drive.ID, srcRel, newPath, destClean)

	srcParent := filepath.ToSlash(filepath.Dir(srcRel))
	if srcParent == "." {
		srcParent = ""
	}
	_ = metadata.InvalidateFolderMeta(drive.ID, srcParent)
	_ = metadata.InvalidateFolderMeta(drive.ID, destClean)

	destInfo, _ := os.Stat(destFull)

	// Move corresponding thumbnail file or folder
	if destInfo != nil && destInfo.IsDir() {
		oldThumb := filepath.Join(rootPath, ".thumbnails", filepath.FromSlash(srcRel))
		newThumb := filepath.Join(rootPath, ".thumbnails", filepath.FromSlash(newPath))
		if _, statErr := os.Stat(oldThumb); statErr == nil {
			_ = os.MkdirAll(filepath.Dir(newThumb), 0755)
			_ = os.Rename(oldThumb, newThumb)
		}
	} else {
		oldThumb := filepath.Join(rootPath, ".thumbnails", filepath.FromSlash(srcRel)+".jpg")
		newThumb := filepath.Join(rootPath, ".thumbnails", filepath.FromSlash(newPath)+".jpg")
		if _, statErr := os.Stat(oldThumb); statErr == nil {
			_ = os.MkdirAll(filepath.Dir(newThumb), 0755)
			_ = os.Rename(oldThumb, newThumb)
		}
	}

	LogInfo("[STORAGE SERVICE] Đã di chuyển thành công %s đến %s", srcRel, destRel)
	return nil
}

func GetFileItem(baseDir, relPath, drive string) any {
	cleanRel := filepath.ToSlash(filepath.Clean(relPath))
	fullPath := filepath.Join(baseDir, cleanRel)
	info, err := os.Stat(fullPath)
	if err != nil || info.IsDir() {
		return nil
	}
	name := info.Name()
	if drive == "" {
		drive = "HDD"
	}
	encodedPath := EncodePathSegments(cleanRel)

	if IsImageFile(name) {
		w, h := GetImageDimensions(fullPath, info.ModTime())
		return &models.PictureItem{
			Type:         "picture",
			Name:         name,
			Path:         cleanRel,
			Size:         info.Size(),
			ModTime:      info.ModTime(),
			Width:        w,
			Height:       h,
			Extension:    strings.TrimPrefix(filepath.Ext(name), "."),
			URL:          fmt.Sprintf("/api/v1/pictures/%s/%s", drive, encodedPath),
			ThumbnailURL: fmt.Sprintf("/api/v1/thumbnails/%s/%s", drive, encodedPath),
		}
	}
	if IsVideoFile(name) {
		w, h := GetVideoDimensions(fullPath, info.ModTime())
		resolution := ""
		if w > 0 && h > 0 {
			resolution = fmt.Sprintf("%dx%d", w, h)
		}
		return &models.VideoItem{
			Type:         "video",
			Name:         name,
			Path:         cleanRel,
			Size:         info.Size(),
			ModTime:      info.ModTime(),
			Width:        w,
			Height:       h,
			Resolution:   resolution,
			Extension:    strings.TrimPrefix(filepath.Ext(name), "."),
			URL:          fmt.Sprintf("/api/v1/videos/%s/%s", drive, encodedPath),
			ThumbnailURL: fmt.Sprintf("/api/v1/thumbnails/%s/%s", drive, encodedPath),
		}
	}
	return nil
}
