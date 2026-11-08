package copyop

// VideoCopyParams chứa tham số sao chép tệp video
type VideoCopyParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

// VideoCopyOutput chứa kết quả sao chép video
type VideoCopyOutput struct {
	SrcDrive     string `json:"src_drive"`
	SrcPath      string `json:"src_path"`
	DestDrive    string `json:"dest_drive"`
	DestPath     string `json:"dest_path"`
	NewPath      string `json:"new_path,omitempty"`
	NewName      string `json:"new_name,omitempty"`
	Copied       bool   `json:"copied"`
	Conflict     bool   `json:"conflict,omitempty"`
	ConflictItem string `json:"conflict_item,omitempty"`
}

// ExecuteCopyVideo khung hàm sao chép video (sẽ triển khai chi tiết ở bước tiếp theo)
func ExecuteCopyVideo(params VideoCopyParams) (*VideoCopyOutput, error) {
	// TODO: Triển khai kiểm tra trùng tên và sao chép video
	return nil, nil
}
