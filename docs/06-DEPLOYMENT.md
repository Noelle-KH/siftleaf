# Siftleaf — 雲端部署指南（Cloudflare Pages + Render + Turso + R2）

本指南對應 [03-ARCHITECTURE.md](./03-ARCHITECTURE.md) 的輕量零固定月費託管組合。

## 1. 資料庫：Turso（libSQL / SQLite）
1. 建立 Turso 資料庫：`turso db create siftleaf`
2. 取得連線資訊：
   - `DATABASE_URL`：`libsql://<db-name>-<org>.turso.io`
   - `DATABASE_AUTH_TOKEN`：`turso db tokens create siftleaf`
3. 後端啟動時 `apps/api/src/server.ts` 會自動執行 `initSchema()` 建立 11 張多租戶資料表。

## 2. 物件儲存：Cloudflare R2
1. 建立私有 Bucket：`siftleaf-books`（**勿開啟 Public Access**，所有檔案一律經由後端驗證 `user_id` 後以 Range 串流提供）。
2. 取得 S3 相容憑證填入 `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET_NAME`。

## 3. 後端 API：Render Web Service
- **Root Directory**：專案根目錄
- **Build Command**：`pnpm install --frozen-lockfile && pnpm --filter @siftleaf/shared build && pnpm --filter @siftleaf/api build`
- **Start Command**：`node apps/api/dist/server.js`
- **Health Check Path**：`/api/health`
- **必要環境變數**：參考根目錄 `.env.example`（務必以 `openssl rand -hex 32` 產生 32-byte `MASTER_ENCRYPTION_KEY` 與設定 `NODE_ENV=production`）。

## 4. 前端靜態站：Cloudflare Pages
- **Build Command**：`pnpm install --frozen-lockfile && pnpm --filter @siftleaf/shared build && pnpm --filter @siftleaf/web build`
- **Build Output Directory**：`apps/web/dist`
- **環境變數**：`VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
