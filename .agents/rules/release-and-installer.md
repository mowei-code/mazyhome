# MazyHome 推播遠端與本機 Windows Installer 同步規則

- **推播時同步打包本機安裝檔（強制）**：
  - 每當使用者明確授權執行 **推播遠端（`git push`）** 時，必須依照以下順序作業：
    1. 先檢查 `release/` 是否存在舊版 `.exe` 安裝程式，並在回覆中**主動提醒使用者先備份舊版本**（如需保留）。
    2. 確認 `npm run build` 通過後，執行 `git commit` 與 `git push origin main`。
    3. 同時執行 `npm run build:desktop`，將最新版 Windows Setup 安裝檔產出並**覆蓋前一個版本**於 `release/`（獨立於 `dist/` 之外，避免被 `npm run build` 清空；且不將 `release/` 提交或推播至 Git）。
  - 回報結果時，需同時列出遠端 Commit 資訊與新版 `.exe` 檔案路徑、大小與覆蓋提醒。

