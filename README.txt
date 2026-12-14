帳款小祕書 PWA v1.0
將本資料夾所有檔案上傳至獨立 GitHub repository 的 main 根目錄。Settings > Pages > Deploy from a branch > main / (root) > Save。使用 Pages 提供的 HTTPS 網址，在 iPhone Safari 開啟，分享 > 加入主畫面。第一次開啟後等待離線快取完成，再測試飛航模式。
資料僅存 IndexedDB；程式無外部 API、追蹤或通知。備份使用 AES-GCM 與 PBKDF2，請保管密碼。分享/下載後請確認檔案確實保存；備份日期代表匯出操作，不代表已確認檔案存在。還原會取代全部資料。舊版 IPA 的資料格式尚未核對，不能直接匯入。
更新時保留相同 HTTPS 網址及路徑，更新 service worker CACHE 版本。關閉所有 App 視窗再開啟以啟用新版本。不要清除網站資料。公開 GitHub repository 只放程式，不放備份。
測試：新增每月 31 日帳款、完成後確認下月月底、修改、刪除、備份還原、關閉重開、飛航模式。尚未在 iPhone 實機驗證。
