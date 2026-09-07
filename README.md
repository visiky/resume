# 在线简历生成器

基于 [visiky/resume](https://github.com/visiky/resume) 的二次开发。Vite + React 18 + Tailwind + shadcn。当前版本是无需注册、无需后端的本地简历制作工具。

画布直编辑、区块与条目排序、自定义区块、JSON 导入导出、打印 PDF。无需账号和后端，草稿自动保存在当前浏览器的 localStorage 中。

保留原来的三套模板：经典双栏、简约单栏、色带单栏。左侧「模板」可以直接切换，内容和主题色不变，选择会随草稿、JSON 和分享链接保存。没有模板信息的旧配置默认使用模板 3。

## 本地开发

```bash
pnpm install
pnpm dev
```

- 开发：<http://localhost:5173/>
- 测试：`pnpm test`
- 构建：`pnpm build`
- 浏览器回归：先运行 `pnpm dev`，再运行 `pnpm exec playwright install chromium` 和 `pnpm test:e2e`。可通过 `PLAYWRIGHT_EXECUTABLE_PATH` 指定本机浏览器，通过 `TEST_BASE_URL` 指定测试地址。截图和打印 PDF 保存在 `.cache/editor-qa/`。
- 模板回归：`pnpm test:templates`，检查三套模板的布局、切换、编辑、打印和移动端显示。设置 `UPDATE_TEMPLATE_PREVIEWS=1` 运行同一命令会用示例内容重新生成 `public/templates/` 中的真实模板缩略图。

部署走 [Vercel](https://vercel.com)。连这个仓库后会按 `vercel.json` 把所有路径回退到 `index.html`。

## 地址参数与分享片段

| 参数 | 说明 | 默认 |
| --- | --- | --- |
| `data` | 压缩后的分享配置；新链接放在 URL 片段中，旧查询参数链接仍可读取 | 无 |
| `mode` | `edit` 进入编辑，`read` 为只读 | 首页为 `edit`，分享链接为 `read` |

新分享链接使用 `#data=...&mode=read`，分享内容不会随首次站点请求发送；它不是加密，持有链接的人仍可查看内容。加载顺序：`data` → 本地草稿 → 默认示例简历。查看分享链接不会覆盖本地草稿；对分享内容进行编辑后，会作为本地草稿保存并移除地址栏中的分享数据。

用户自己的简历请通过编辑器中的「导入配置」上传本地 JSON 文件。

示例：

```
https://your-app.vercel.app/
https://your-app.vercel.app/?mode=read
```

## 保存简历

字段按 Enter 或失焦提交，多行字段按 Enter 换行，Escape 取消当前编辑。修改会在停止输入约 300ms 后自动保存；打印、切换页面或关闭页面前会立即刷新待保存草稿。存储不可用或空间不足时会显示失败提示，此时应导出 JSON 备份。清理浏览器数据会删除本地草稿。

侧栏可修改区块名称、显示或隐藏区块，以及添加文本型和列表型自定义区块。区块和条目都可通过拖拽手柄排序；键盘可用空格拾取、方向键移动、空格放下、Escape 取消。个人信息头部固定。删除需要确认；内置区块删除后保留隐藏的空区块，可重新显示并添加内容。自定义区块删除后移除。

编辑控件在悬停或选中时显示，不参与正文排版。空白可选字段和空区块仅在选中后出现在画布中，仍可随时从「内容」侧栏编辑。双栏模板支持在区块设置中选择「所在栏」，各栏内可拖动排序；切换回单栏不会丢失栏位设置。

「导出 JSON」用于备份；「更多操作」中可恢复默认内容。JSON 导入上限为 5 MiB，当前支持 `schemaVersion: 1`，更高版本会拒绝导入以避免数据丢失。分享链接包含完整简历，持有者均可查看，请谨慎发送。分享默认以只读模式打开；本地头像会自动压缩，仍超过 4,000 字符或生成后超过 8,000 字符的内容不能通过 URL 分享，请改用 JSON。PDF 使用浏览器打印，编辑控件不会出现在文件中。

单栏模板会按 A4 高度预览。若单个条目本身超过一页，预览会自动增高而不裁切内容，打印时由浏览器继续分页。

配置增加 `schemaVersion: 1`、`sectionOrder`、`hiddenSections` 和 `customSections`。内置列表条目使用稳定的 `id`；旧 JSON 和分享数据加载时会补齐 ID、默认字段和区块顺序。自定义区块支持 `text` 与 `list`，列表条目包含标题、副标题、时间、内容和链接，不支持自由 CSS 布局。

`template` 使用 `template1`、`template2` 或 `template3`；`sectionColumns` 是可选的区块 ID 到 `sidebar` / `main` 的映射。双栏默认左栏展示个人资料、教育、技能等，右栏展示工作、项目和自定义区块。

## 仓库

- 本仓库：<https://github.com/fallingduck/myresume>
- 上游（已停更）：<https://github.com/visiky/resume>
