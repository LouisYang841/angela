# Angela Remote · terminal layout on a phone

This branch builds the real client. The browser connects to an Angela process through the existing encrypted WebSocket protocol. It has no model credentials or demo conversation store.

## Try it on the development machine

Use Go as specified in `go.mod` and Node.js 24. From the repository root, run these commands in separate terminals.

```sh
npm --prefix web ci && npm --prefix web run dev
```

```sh
go run -ldflags='-X github.com/NaturalSelect/angela/internal/remote.webOrigin=http://127.0.0.1:5173' .
```

Run `/remote`, select **Local only**, and start sharing. Open the Browser link or paste the WebSocket link into the client at `http://127.0.0.1:5173/`. Chrome device emulation with touch enabled exercises the phone controls.

## Pair from a phone with a fork on GitHub Pages

Build with `npm --prefix web ci && npm --prefix web run build`. Host the contents of `web/dist` at your trusted HTTPS Pages site. The repository workflow only publishes from main. Pushing this branch does not change a live site.

For a client served at `https://louisyang841.github.io/angela/`, build the host from this branch with the exact origin and project directory.

```sh
go build -ldflags='-X github.com/NaturalSelect/angela/internal/remote.webOrigin=https://louisyang841.github.io -X github.com/NaturalSelect/angela/internal/remote.webProject=angela' -o angela-mobile .
./angela-mobile
```

For another site, replace both values. Omit the project setting for a site served at the domain root. The origin is trusted across all paths on that host. Use a domain you control. The project directory only changes the generated link and QR code.

Run `/remote` and select **Tailscale Funnel** or **Custom WSS proxy** for cross-device access. See the [remote setup guide](../README.md#remote-control). Use the camera to open the Browser link or paste either link and verify the host before connecting. Keep links and QR codes private. Disconnecting leaves the host sharing until you stop it in Angela.

## Touch controls

- On an empty terminal draft, compose in the native text field. **Review** transfers text to the host. Check the resulting draft before **Send**. Multiline text uses terminal paste semantics. Check any attachments or shell mode changes.
- Use the **/** button to open commands, or type a single slash in an empty phone draft. For live slash completions or terminal shortcuts use **+ → Type directly in terminal**. Existing host drafts, commands, and dialogs use the terminal editor. Local text is held in memory and cleared on session change, pause, or disconnect.
- Tap the history icon to open the session list. Scrolling on a phone only browses the list. Use the operation row to open, rename, delete, or filter. Closing the picker without changing sessions restores your local draft. Tap an option and wait for the host to highlight it before confirming. For approvals, **Confirm** applies to the host-selected option. Review hidden arguments on the terminal.

The touch menus use [Vaul](https://vaul.emilkowal.ski/), the drawer primitive used by shadcn/ui. The draft uses [react-textarea-autosize](https://github.com/Andarist/react-textarea-autosize). Terminal input handling, Markdown filtering, history, and pairing stay with Angela.

## Verify

After building the web client, run `go test ./internal/remote`, then `cd web && npx playwright install chromium --only-shell && npm test`. The browser suite uses an ephemeral Go controller and exercises touch interactions without calling a model.
