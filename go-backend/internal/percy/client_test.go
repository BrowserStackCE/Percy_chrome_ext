package percy

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSnapshotRequestContract(t *testing.T) {
	tests := []struct {
		name string
		send func(*Client) error
		want string
	}{
		{
			name: "popup snapshot",
			send: func(client *Client) error {
				return client.Snapshot(SnapshotInput{
					Name:             "Product detail",
					URL:              "https://example.com/products/1",
					DOM:              "<!DOCTYPE html><html></html>",
					Widths:           []int{1028, 360},
					MinHeight:        900,
					EnableJavaScript: true,
					PercyCSS:         ".hidden { display: none; }",
					Scope:            "#main",
				})
			},
			want: `{"name":"Product detail","url":"https://example.com/products/1","domSnapshot":"\u003c!DOCTYPE html\u003e\u003chtml\u003e\u003c/html\u003e","widths":[1028,360],"minHeight":900,"enableJavaScript":true,"percyCSS":".hidden { display: none; }","scope":"#main"}`,
		},
		{
			name: "runner snapshot",
			send: func(client *Client) error {
				return client.Snapshot(SnapshotInput{
					Name:      "Checkpoint 1",
					URL:       "https://example.com/cart",
					DOM:       "<!DOCTYPE html><html><body>cart</body></html>",
					Widths:    []int{1280},
					MinHeight: 800,
				})
			},
			want: `{"name":"Checkpoint 1","url":"https://example.com/cart","domSnapshot":"\u003c!DOCTYPE html\u003e\u003chtml\u003e\u003cbody\u003ecart\u003c/body\u003e\u003c/html\u003e","widths":[1280],"minHeight":800}`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var gotBody string
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodPost || r.URL.Path != "/percy/snapshot" {
					t.Errorf("request = %s %s, want POST /percy/snapshot", r.Method, r.URL.Path)
				}
				if got := r.Header.Get("Content-Type"); got != "application/json" {
					t.Errorf("Content-Type = %q, want application/json", got)
				}
				body, err := io.ReadAll(r.Body)
				if err != nil {
					t.Errorf("read request body: %v", err)
					return
				}
				gotBody = string(body)
				w.WriteHeader(http.StatusOK)
			}))
			defer server.Close()

			client := NewClientWithBaseURL(server.URL + "/")
			if err := tt.send(client); err != nil {
				t.Fatalf("send snapshot: %v", err)
			}
			if gotBody != tt.want {
				t.Errorf("request body = %s, want %s", gotBody, tt.want)
			}
		})
	}
}
