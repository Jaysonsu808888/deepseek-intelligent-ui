# Deepseek UI 中国大陆一体化中转网关（Cloudflare Worker）

让中国大陆桌面端用户**无需 GitHub 账号、无需代理**即可：
- 一键提交反馈（含脱敏截图自动归档至 `feedback-assets` 分支并生成 jsDelivr 国内图床链接）
- 实时拉取反馈状态与开发者回复（`GET /api/feedback/:number`）
- 代理更新清单与 Release 安装包流式下载（`/updates/*`）

> **重要提示（中国大陆网络必读）**：
> Cloudflare 默认分配的 `*.workers.dev` 域名在中国大陆普遍被 DNS 污染，**无法直连**。
> 部署后请务必在 Cloudflare 控制台 → Workers → **Settings → Domains & Routes → Add Custom Domain** 绑定你自己的域名（例如 `gateway.your-domain.com`），再将该域名填入 `Deepseek UI Admin → 中国大陆分发 → config.json`。

## 部署步骤（免费档每日 10 万次请求）

1. 在 GitHub 创建一个 **Fine-Grained Personal Access Token**：
   - Repository access：仅选择 `Jaysonsu808888/deepseek-intelligent-ui`
   - Repository permissions：
     - `Issues`: **Read and write**
     - `Contents`: **Read and write**（仅用于将用户截图归档至 `feedback-assets` 分支）
2. 执行部署命令：
   ```bash
   cd relay/cloudflare-worker
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN
   # 可选：启用防刷密钥
   npx wrangler secret put APP_SECRET
   npx wrangler deploy
   ```
3. 绑定自定义域名后，在浏览器访问 `https://gateway.your-domain.com/api/health` 返回 `{ "ok": true }` 即部署成功。
4. 在 `Deepseek UI Admin → 中国大陆分发` 中将域名填入 `feedback.relayUrls` 并推送至 `updates` 分支，所有已安装客户端将在下次打开时自动热更新生效，无需重新打包！
