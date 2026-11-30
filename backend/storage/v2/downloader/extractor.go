package downloader

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"backend/utils"
)

// GetCached7zBinary trả về tên lệnh 7-Zip đã được cache thành công (nếu có).
func GetCached7zBinary() string {
	return utils.GetCachedTool(utils.Tool7Zip.Name)
}

// SetCached7zBinary lưu lại tên lệnh 7-Zip vào bộ nhớ đệm an toàn.
func SetCached7zBinary(cmdName string) {
	utils.SetCachedTool(utils.Tool7Zip.Name, cmdName)
}

// Ensure7zBinary lấy ngay binary từ cache nếu có; nếu chưa có thì kiểm tra và lưu cache.
func Ensure7zBinary(ctx context.Context) (string, error) {
	return utils.EnsureTool(ctx, utils.Tool7Zip)
}

// Init7zStartupCheck được gọi một lần duy nhất lúc khởi động backend Storage để kiểm tra và nạp cache 7-Zip.
func Init7zStartupCheck(ctx context.Context) (string, string, error) {
	return utils.InitToolStartup(ctx, utils.Tool7Zip)
}

// ExtractVersionBanner bóc tách dòng phiên bản đầu tiên từ output của 7-Zip.
func ExtractVersionBanner(output string) string {
	return utils.ExtractBannerLine(output, utils.Tool7Zip.VersionPrefix)
}

// GetInstallGuide trả về câu lệnh cài đặt nhanh tương ứng với hệ điều hành hiện tại.
func GetInstallGuide(goos string) string {
	return utils.Tool7Zip.GetInstallGuide(goos)
}

// Test7zCommand thử thực thi trực tiếp lệnh kiểm tra thông tin 7-Zip.
func Test7zCommand(ctx context.Context, cmdName string) (string, error) {
	return utils.TestSingleToolCommand(ctx, cmdName, utils.Tool7Zip.VersionArgs, utils.Tool7Zip.VersionPrefix)
}

// Verify7zLibrary thực thi trực tiếp các lệnh kiểm tra phiên bản 7-Zip.
func Verify7zLibrary(ctx context.Context) (string, string, error) {
	return utils.VerifyTool(ctx, utils.Tool7Zip)
}

// ExtractOptions cấu hình cho tác vụ giải nén file archive.
type ExtractOptions struct {
	ArchivePath string
	TargetDir   string
	Password    string
}

// ExtractResult kết quả sau khi giải nén thành công.
type ExtractResult struct {
	ExtractedDir  string
	CleanedSource bool
}

// ExtractionError lưu thông tin lỗi kèm mã phân loại (PASSWORD_REQUIRED, WRONG_PASSWORD, EXTRACTION_FAILED).
type ExtractionError struct {
	Code    string
	Message string
}

func (e *ExtractionError) Error() string {
	return e.Message
}

// StripArchiveExtension loại bỏ phần mở rộng của file nén để lấy tên thư mục đích.
func StripArchiveExtension(filename string) string {
	lower := strings.ToLower(filename)
	for _, ext := range []string{".tar.gz", ".tar.bz2", ".tar.xz", ".rar", ".zip", ".7z", ".tar", ".gz", ".xz", ".bz2", ".cbr", ".cbz", ".tgz"} {
		if strings.HasSuffix(lower, ext) {
			return strings.TrimSpace(filename[:len(filename)-len(ext)])
		}
	}
	return filename
}

// ResolveExtractTargetDir xác định thư mục đích trực tiếp cùng cấp với file nén trên cùng ổ đĩa.
func ResolveExtractTargetDir(archivePath string) string {
	dir := filepath.Dir(archivePath)
	base := filepath.Base(archivePath)
	folderName := StripArchiveExtension(base)
	return filepath.Join(dir, folderName)
}

// Execute7zExtract thực thi lệnh giải nén trực tiếp bằng 7-Zip.
func Execute7zExtract(ctx context.Context, cmdName, archivePath, targetDir, password string) ([]byte, error) {
	_ = os.RemoveAll(targetDir)
	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create extract destination: %w", err)
	}

	args := []string{"x", archivePath, "-o" + targetDir, "-y", "-bsp1"}
	if strings.TrimSpace(password) == "" {
		args = append(args, "-p-")
	} else {
		args = append(args, "-p"+strings.TrimSpace(password))
	}

	cmd := exec.CommandContext(ctx, cmdName, args...)
	return cmd.CombinedOutput()
}

// ClassifyExtractionError phân tích output để trích xuất mã lỗi chính xác (100% Tiếng Anh).
func ClassifyExtractionError(output []byte, hasPassword bool) *ExtractionError {
	msg := strings.ToLower(string(output))
	if strings.Contains(msg, "wrong password") || strings.Contains(msg, "encrypted") || strings.Contains(msg, "cannot open encrypted") {
		if hasPassword {
			return &ExtractionError{
				Code:    "WRONG_PASSWORD",
				Message: "Incorrect password. Please re-enter.",
			}
		}
		return &ExtractionError{
			Code:    "PASSWORD_REQUIRED",
			Message: "Archive requires a password to extract.",
		}
	}
	trimmed := strings.TrimSpace(string(output))
	if trimmed == "" {
		trimmed = "Unknown 7-Zip execution error"
	}
	return &ExtractionError{
		Code:    "EXTRACTION_FAILED",
		Message: fmt.Sprintf("Extraction failed: %s", trimmed),
	}
}

// FlattenExtractedFolder làm phẳng nếu sau khi giải nén chỉ có duy nhất 1 thư mục con lồng bên trong.
func FlattenExtractedFolder(targetDir string) (string, error) {
	entries, err := os.ReadDir(targetDir)
	if err != nil {
		return targetDir, err
	}
	if len(entries) == 1 && entries[0].IsDir() {
		return filepath.Join(targetDir, entries[0].Name()), nil
	}
	return targetDir, nil
}

// CleanArchiveSource xóa file nén gốc (.rar/.zip) sau khi giải nén xong để giải phóng dung lượng đĩa.
func CleanArchiveSource(archivePath string) error {
	if strings.TrimSpace(archivePath) == "" {
		return nil
	}
	return os.Remove(archivePath)
}

// ExtractArchive điều phối toàn bộ quá trình giải nén trực tiếp vào thư mục đích trên cùng ổ đĩa.
func ExtractArchive(ctx context.Context, opts ExtractOptions) (*ExtractResult, error) {
	cmdName, err := Ensure7zBinary(ctx)
	if err != nil {
		return nil, err
	}

	targetDir := opts.TargetDir
	if strings.TrimSpace(targetDir) == "" {
		targetDir = ResolveExtractTargetDir(opts.ArchivePath)
	}

	output, runErr := Execute7zExtract(ctx, cmdName, opts.ArchivePath, targetDir, opts.Password)
	if runErr != nil {
		_ = os.RemoveAll(targetDir)
		return nil, ClassifyExtractionError(output, strings.TrimSpace(opts.Password) != "")
	}

	finalDir, _ := FlattenExtractedFolder(targetDir)
	_ = CleanArchiveSource(opts.ArchivePath)

	return &ExtractResult{
		ExtractedDir:  finalDir,
		CleanedSource: true,
	}, nil
}
