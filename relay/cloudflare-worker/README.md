# 意见反馈中转服务（Cloudflare Worker）

桌面端用户**不需要 GitHub 账号**即可在软件内提交意见反馈到你的 GitHub Issues，同时**绝不把 GitHub Token 打包进客户端安装包**。

## 部署步骤（免费档即可）

1. 在 GitHub 创建一个 **Fine-Grained Personal Access Token**：
   - Repository access：仅选择你的 `deepseek-intelligent-ui` 仓库
   - Permissions：仅开启 `Issues: Read and write`（不要授予任何其他权限）
2. 修改 `wrangler.toml` 中的 `GITHUB_OWNER` 与 `GITHUB_REPO`。
3. 使用 Wrangler 登录并部署：
   ```bash
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler deploy
   ```
4. 将部署得到的 `https://deepseek-intelligent-ui-feedback-relay.<你的子域>.workers.dev` 填入客户端：
   - 打包前写入 GitHub Actions Variables：`VITE_FEEDBACK_RELAY_URL`
   - 或在软件「设置 → 反馈中转服务地址」中临时填入测试。
