package copyop

// PhotoCopyParams chứa tham số sao chép tệp ảnh
type PhotoCopyParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

// PhotoCopyOutput chứa kết quả sao chép ảnh
type PhotoCopyOutput struct {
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

// ExecuteCopyPhoto khung hàm sao chép ảnh (sẽ triển khai chi tiết ở bước tiếp theo)
func ExecuteCopyPhoto(params PhotoCopyParams) (*PhotoCopyOutput, error) {
	// TODO: Triển khai kiểm tra trùng tên và sao chép ảnh
	return nil, nil
}
