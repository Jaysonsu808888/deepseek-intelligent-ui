# Deepseek UI 国内服务器 / Serverless 零依赖网关 (`china-node-gateway`)

与 `relay/cloudflare-worker` 接口 100% 一致，**零第三方依赖**（仅需 Node.js >= 20），可直接部署至：
- 阿里云 / 腾讯云 / 华为云轻量应用服务器（建议配合 Nginx + HTTPS）
- 阿里云函数计算 (FC) / 腾讯云云函数 (SCF) Web 函数（建议选用香港或海外节点直连 GitHub API）
- 任何支持 Docker 的主机

## 快速启动

```bash
export GITHUB_TOKEN="github_pat_你的FineGrainedToken"
export GITHUB_OWNER="Jaysonsu808888"
export GITHUB_REPO="deepseek-intelligent-ui"
export APP_SECRET="可选客户端校验密钥"
export PORT=8787
node server.mjs
```

或使用 Docker：

```bash
docker build -t deepseek-ui-gateway .
docker run -d --restart=always -p 8787:8787 \
  -e GITHUB_TOKEN="github_pat_xxx" \
  -e GITHUB_OWNER="Jaysonsu808888" \
  -e GITHUB_REPO="deepseek-intelligent-ui" \
  -e APP_SECRET="可选密钥" \
  deepseek-ui-gateway
```

## 接口列表

| 方法与路径 | 说明 |
| :--- | :--- |
| `GET /api/health` | 健康检查（客户端与管理员台「测速体检」调用） |
| `POST /api/feedback` | 提交脱敏反馈与截图（自动归档至 `feedback-assets` 分支） |
| `GET /api/feedback/:number` | 查询反馈工单状态与开发者回复 |
| `GET /updates/config.json` | 代理 `updates` 分支动态分发配置 |
| `GET /updates/:channel/:file` | 代理 `manifest.json` / `latest.yml` / `beta.yml` |
| `GET /updates/download/:tag/:file` | 流式代理 GitHub Release 安装包（支持 Range 断点续传） |
