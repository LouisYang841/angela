package model

import (
	"strings"
	"testing"

	uv "github.com/charmbracelet/ultraviolet"
	"github.com/stretchr/testify/require"

	"github.com/NaturalSelect/angela/internal/remote"
	"github.com/NaturalSelect/angela/internal/ui/dialog"
)

func TestRemoteTerminalCells(t *testing.T) {
	t.Parallel()
	buf := uv.NewScreenBuffer(40, 2)
	uv.NewStyledString("中文 \x1b[1mAngela\x1b[0m").Draw(buf, buf.Bounds())
	buf.Line(0)[0].Link = uv.NewLink("https://example.org", "")
	frame := terminalRows(&buf)
	require.NotNil(t, frame)
	require.Contains(t, frame.Rows[0], "中文")
	require.Contains(t, frame.Rows[0], "Angela")
	require.NotContains(t, frame.Rows[0], "example.org")
	buf.Line(1)[0].Content = "\x1b[2J"
	require.Nil(t, terminalRows(&buf))
}

func TestRemoteTerminalPreview(t *testing.T) {
	// The local-only mirror must be explicitly enabled by the host build.
	old := remote.TerminalPreview
	t.Cleanup(func() { remote.TerminalPreview = old })
	remote.TerminalPreview = "local"
	m, _ := remoteUI(t)
	m.status = NewStatus(m.com, m)
	r := startControl(t, m)
	first := r.attach()
	require.NotNil(t, first.Terminal)
	require.Len(t, first.Terminal.Rows, m.height)
	next := r.key("界")
	require.NotNil(t, next.Terminal)
	require.Contains(t, strings.Join(next.Terminal.Rows, ""), "界")
	m.openDialog(dialog.RemoteID)
	m.Update(plainMsg{})
	require.Equal(t, remote.Changes{Paused: true}, r.receive("pause"))
	require.Nil(t, m.control.frame)
	m.dialog.CloseDialog(dialog.RemoteID)
	m.Update(plainMsg{})
	require.NotNil(t, r.receive("snapshot").Terminal)
}
