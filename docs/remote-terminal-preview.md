# Remote Terminal · Phase 2 实验存档

基线：`NaturalSelect/angela` 的 `dev`，`e21eca4`。这条分支验证一个问题：能否让浏览器复用 Angela 已有的 TUI，而不是重新实现每一种工具和菜单？它与 `feat/remote-ui-redesign` 是两条独立实验路线。

## 运行本机预览

仅在可丢弃且无敏感内容的工作区测试。实验版能看到比结构化 Web 客户端更多的信息，包括屏幕上的路径、命令输出和差异。请勿转发配对链接，不要将本地监听器代理到公网。

在仓库根目录启动前端：

```sh
cd web
npm ci
node wasm/build.mjs
./node_modules/.bin/vite --host 127.0.0.1 --port 5175 --strictPort
```

另开一个终端，在仓库根目录构建独立预览程序：

```sh
CGO_ENABLED=0 go build -ldflags='-X github.com/NaturalSelect/angela/internal/remote.webOrigin=http://127.0.0.1:5175 -X github.com/NaturalSelect/angela/internal/remote.TerminalPreview=local' -o "$HOME/angela-terminal-preview" .
```

在测试目录中启动 `~/angela-terminal-preview`，输入 `/remote`，选择 **Local only**，检查共享警告并确认。使用 Browser 链接，或在 `http://127.0.0.1:5175/` 粘贴 WebSocket 配对链接。普通构建不启用镜像。结束后在宿主停止共享或退出 Angela。

## 目前验证到哪里

- 使用 `UI.Draw` 按宿主尺寸绘制 Ultraviolet 缓冲区，移除超链接元数据，传输字符行及光标；通过现有加密事件通道发送变更后的完整帧。浏览器使用 xterm.js，只接受文本和 SGR 样式，不创建通用远程 Shell。
- 输入沿用现有按键事件和面板绑定。受限界面暂停共享，部分面板退回原结构化客户端。只有实验构建的本机模式发送镜像。
- 已检查 TypeScript、Vite 生产构建、Go 远程控制测试，以及中文输入、帧传输、暂停与恢复。测试不能代替实际设备上的完整验收。
- 未解决：手机窄屏独立布局、长会话全帧带宽和额外绘制开销、浏览器输入法及断线恢复的系统性回归、分享范围的完整安全评审。不要作为默认发布版本。

## 再次评估时

在同一台手机上对比两条分支，只做三个真实任务：读懂一次工具调用、切换会话并继续输入、核对并拒绝一次权限请求。记录哪些步骤必须缩放、切回宿主或猜按键。先确认用户真正需要的是画面一致、操作一致，还是离开电脑后仍能完成任务，再决定下一步。
