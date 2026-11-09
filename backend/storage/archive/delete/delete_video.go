package deleteop

// VideoDeleteParams chứa tham số đầu vào cho tác vụ xóa video
type VideoDeleteParams struct {
	Drive string
	Path  string
}

// VideoDeleteOutput chứa kết quả xóa video
type VideoDeleteOutput struct {
	Drive   string `json:"drive"`
	Path    string `json:"path"`
	Deleted bool   `json:"deleted"`
}

// ExecuteDeleteVideo thực hiện xóa tệp video, xóa metadata và dọn dẹp cache thumbnail
func ExecuteDeleteVideo(params VideoDeleteParams) (*VideoDeleteOutput, error) {
	out, err := executeDeleteSingleMediaFile(params.Drive, params.Path, "video")
	if err != nil {
		return nil, err
	}
	if out == nil {
		return nil, nil
	}
	return &VideoDeleteOutput{
		Drive:   out.Drive,
		Path:    out.Path,
		Deleted: out.Deleted,
	}, nil
}
