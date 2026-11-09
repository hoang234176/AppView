package moveop

// VideoMoveParams chứa tham số đầu vào cho tác vụ di chuyển video
type VideoMoveParams struct {
	SrcDrive      string
	SrcRelPath    string
	DestDrive     string
	DestRelFolder string
	Resolution    string
	TaskID        string
}

// VideoMoveOutput chứa kết quả di chuyển video
type VideoMoveOutput struct {
	SrcDrive     string `json:"src_drive"`
	SrcPath      string `json:"src_path"`
	DestDrive    string `json:"dest_drive"`
	DestPath     string `json:"dest_path"`
	NewPath      string `json:"new_path,omitempty"`
	NewName      string `json:"new_name,omitempty"`
	Moved        bool   `json:"moved"`
	Conflict     bool   `json:"conflict,omitempty"`
	ConflictItem string `json:"conflict_item,omitempty"`
}

// ExecuteMoveVideo thực hiện di chuyển tệp video
func ExecuteMoveVideo(params VideoMoveParams) (*VideoMoveOutput, error) {
	out, err := executeMoveSingleMediaFile(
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
	return &VideoMoveOutput{
		SrcDrive:     out.SrcDrive,
		SrcPath:      out.SrcPath,
		DestDrive:    out.DestDrive,
		DestPath:     out.DestPath,
		NewPath:      out.NewPath,
		NewName:      out.NewName,
		Moved:        out.Moved,
		Conflict:     out.Conflict,
		ConflictItem: out.ConflictItem,
	}, nil
}
