# Siftleaf — 雲端部署指南（Cloudflare Pages + Render + Turso + R2）

本指南對應 [03-ARCHITECTURE.md](./03-ARCHITECTURE.md) 的輕量零固定月費託管組合，並已於 `v1.2.0` 內建正式環境轉接器（`CloudflareR2Storage`、`RealByokAiProvider`、跨網域 CORS + `SameSite=None; Secure` Cookie 與前端 `VITE_API_BASE_URL` 支援）。

## 1. 資料庫：Turso（libSQL / SQLite）
1. 建立 Turso 資料庫：`turso db create siftleaf`
2. 取得連線資訊：
   - `DATABASE_URL`：`libsql://<db-name>-<org>.turso.io`
   - `DATABASE_AUTH_TOKEN`：`turso db tokens create siftleaf`
3. 後端啟動時 `apps/api/src/server.ts` 會自動執行 `initSchema()` 建立／升級 11 張多租戶資料表。

## 2. 物件儲存：Cloudflare R2
1. 建立私有 Bucket：`siftleaf-books`（**勿開啟 Public Access**，所有檔案一律經由後端驗證 `user_id` 後以 Range 串流提供）。
2. 建立 R2 API Token（Object Read & Write），填入：
   - `STORAGE_DRIVER=r2`
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET_NAME=siftleaf-books`

## 3. Google OAuth 2.0（Google Cloud Console）
1. 建立 OAuth 2.0 Web Application Client ID。
2. 將 **Authorized redirect URI** 設為：`https://<your-render-service>.onrender.com/api/auth/google/callback`
3. 取得 `GOOGLE_CLIENT_ID` 與 `GOOGLE_CLIENT_SECRET`。

## 4. 後端 API：Render Web Service
- **Root Directory**：專案根目錄
- **Build Command**：`pnpm install --frozen-lockfile && pnpm --filter @siftleaf/shared build && pnpm --filter @siftleaf/api build`
- **Start Command**：`node apps/api/dist/server.js`
- **Health Check Path**：`/api/health`
- **必要環境變數**：
  - `NODE_ENV=production`（會自動啟用 `RealByokAiProvider`、`SameSite=None; Secure` Cookie，並強制檢查 `MASTER_ENCRYPTION_KEY` 不可為全 0）
  - `APP_ORIGIN=https://<your-pages-domain>.pages.dev`（用於 CORS 白名單與 OAuth 登入後導回）
  - `DATABASE_URL` / `DATABASE_AUTH_TOKEN`
  - `MASTER_ENCRYPTION_KEY`（以 `openssl rand -hex 32` 產生的 64 字元 hex 字串）
  - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI`
  - `STORAGE_DRIVER=r2` / `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET_NAME`

## 5. 前端靜態站：Cloudflare Workers & Pages
專案根目錄已內建 `wrangler.jsonc`（指定靜態資源目錄 `./apps/web/dist` 與 SPA 路由回退），無論使用新版 **Workers Builds** 或經典 **Cloudflare Pages** 皆可直接從根目錄建置：
- **Root Directory**：保留預設（專案根目錄）
- **Build Command**：`pnpm install --frozen-lockfile && pnpm --filter @siftleaf/shared build && pnpm --filter @siftleaf/web build`
- **Deploy Command（新版 Workers Builds）**：`npx wrangler deploy`（若使用經典 Pages 則將 **Build Output Directory** 設為 `apps/web/dist`）
- **環境變數**：
  - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
