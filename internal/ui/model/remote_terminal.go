package model

import (
	"strings"
	"unicode"

	uv "github.com/charmbracelet/ultraviolet"

	"github.com/NaturalSelect/angela/internal/remote"
)

// Only draw at the host size: Draw updates layout and input hit targets.
// Approval, question and private screens keep their existing projection.
func (m *UI) remoteTerminalFrame() *remote.TerminalFrame {
	if m.width < 2 || m.height < 2 || m.width > 400 || m.height > 150 || m.activeInline != nil || len(m.textarea.Value()) > remoteDraftLimit {
		return nil
	}
	panel, safe := m.remotePanel()
	if !safe || panel.ID != m.control.panel.ID || panel.RequestID != m.control.panel.RequestID {
		return nil
	}
	switch panel.ID {
	case "", "commands", "session", "models", "agents", "variants", "sub-sessions", "completions":
	default:
		return nil
	}
	canvas := uv.NewScreenBuffer(m.width, m.height)
	cursor := m.Draw(canvas, canvas.Bounds())
	frame := terminalRows(&canvas)
	if frame != nil && cursor != nil {
		frame.X, frame.Y = cursor.X, cursor.Y
	}
	return frame
}

// Emit only cell text and styles. Never mirror terminal commands or link metadata.
func terminalRows(canvas *uv.ScreenBuffer) *remote.TerminalFrame {
	frame := &remote.TerminalFrame{Rows: make([]string, canvas.Bounds().Dy()), X: -1, Y: -1}
	budget := 256 << 10
	for y := range frame.Rows {
		line := canvas.Line(y)
		for x := range line {
			line[x].Link = uv.Link{}
			if strings.IndexFunc(line[x].Content, unicode.IsControl) >= 0 {
				return nil
			}
		}
		frame.Rows[y] = line.Render()
		budget -= len(frame.Rows[y])
		if budget < 0 {
			return nil
		}
	}
	return frame
}
