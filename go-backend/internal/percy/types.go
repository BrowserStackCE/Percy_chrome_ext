package percy

type HealthResponse struct {
	Success bool `json:"success"`

	Build struct {
		ID  string `json:"id"`
		URL string `json:"url"`
	} `json:"build"`
}

type SnapshotRequest struct {
	Name        string `json:"name"`
	URL         string `json:"url"`
	DomSnapshot string `json:"domSnapshot"`

	Widths    []int `json:"widths,omitempty"`
	MinHeight int   `json:"minHeight,omitempty"`

	EnvironmentInfo []string `json:"environmentInfo,omitempty"`
	ClientInfo      string   `json:"clientInfo,omitempty"`

	EnableJavaScript bool              `json:"enableJavaScript,omitempty"`
	RequestHeaders   map[string]string `json:"requestHeaders,omitempty"`

	PercyCSS string `json:"percyCSS,omitempty"`
	Scope    string `json:"scope,omitempty"`
}

// SnapshotInput is the common in-process representation of a captured page.
// Request normalizes it to the payload expected by the Percy CLI.
type SnapshotInput struct {
	Name             string
	URL              string
	DOM              string
	Widths           []int
	MinHeight        int
	EnableJavaScript bool
	PercyCSS         string
	Scope            string
}

func (s SnapshotInput) Request() SnapshotRequest {
	return SnapshotRequest{
		Name:             s.Name,
		URL:              s.URL,
		DomSnapshot:      s.DOM,
		Widths:           s.Widths,
		MinHeight:        s.MinHeight,
		EnableJavaScript: s.EnableJavaScript,
		PercyCSS:         s.PercyCSS,
		Scope:            s.Scope,
	}
}
