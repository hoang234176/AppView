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

// ExecuteCopyVideo thực hiện toàn bộ quy trình kiểm tra trùng tên và sao chép video
func ExecuteCopyVideo(params VideoCopyParams) (*VideoCopyOutput, error) {
	out, err := executeCopySingleMediaFile(
		params.SrcDrive,
		params.SrcRelPath,
		params.DestDrive,
		params.DestRelFolder,
		params.Resolution,
		params.TaskID,
		"video",
	)
	if err != nil {
		return nil, err
	}
	if out == nil {
		return nil, nil
	}
	return &VideoCopyOutput{
		SrcDrive:     out.SrcDrive,
		SrcPath:      out.SrcPath,
		DestDrive:    out.DestDrive,
		DestPath:     out.DestPath,
		NewPath:      out.NewPath,
		NewName:      out.NewName,
		Copied:       out.Copied,
		Conflict:     out.Conflict,
		ConflictItem: out.ConflictItem,
	}, nil
}
