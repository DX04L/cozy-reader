# Cozy Reader「AI 助理」：結論與待辦

整體現況與工作規則在 [HANDOFF.md](../HANDOFF.md)。本 repo 公開，不要在這裡寫金鑰或個人資料。

> **2027-01-02 進度：**自備金鑰和內建對話面板已完成，下面第 2 節的空白面板已移除。
> 程式：`src/services/cozyAiKeys.ts`（伺服器：加密保存、測試、提問）、`src/app/api/cozy/assistant/route.ts`、`src/services/cozyAssistant.ts`（瀏覽器）、`src/components/settings/CozyAiKeyPanel.tsx`（設定頁）。
> AI 一律經過共用的 `ai-gateway`，對話框是共用的 Pinky-L engine；兩者都是固定版本的原樣複製，版本記在 `migration/shared-engines-lock.json`，不要在這裡改。
> 已採用：金鑰跟著帳號走；設定金鑰前要確認滿 18 歲。「翻譯」保留在選字選單（第 3 節第 5 點已更新）。
> 還沒做：Henry 把自己的額度分享給指定的人（第 4 節「後台」）。

更新：2026-12-28。給接手的 AI。Henry 決定先不做，由下一位接手；開工前先讀第 6 節的待決定事項。

標示方式：**已決定** 是 Henry 說的；**建議** 是我提的，Henry 還沒同意；**已查證** 附來源；**未驗證** 就是還沒測過。

## 1. 目的

Cozy Reader 主要給 Henry 和家人讀書用，親友只是順便。選取文字後，要能翻譯、解釋、追問。

做好的樣子：
- 家人什麼都不用設定，Henry 在後台打開就能用。
- 其他人想用，自己申請 Gemini 金鑰，用自己的額度。
- 沒有金鑰的人仍可以用免費翻譯。

## 2. 現在線上的狀況（要先知道）

- 選字選單已縮短並上線（[PR 41](https://github.com/DX04L/cozy-reader/pull/41)）：6 個粉色、螢光／底線／波浪、添加筆記、複製、比較所選經節（只在聖經）、Pinky-L。
- 「詞典」「翻譯」「搜尋」已從預設選單移除，使用者可從「自訂工具列」加回。
- **選單裡的 Pinky-L 目前打不開，面板是空白的。** 所以線上預設選單現在沒有可用的翻譯和解釋。

### 為什麼壞掉（已查證）

面板用 iframe 嵌入 `https://linfamily.pages.dev/pinky/`。Cozy Reader 的頁面由 `src/middleware.ts` 送出 `Cross-Origin-Embedder-Policy: require-corp`，瀏覽器會擋掉沒有對應標頭的外部頁面（`ERR_BLOCKED_BY_RESPONSE`）。

- 標頭和面板都在 2026-12-06 進入程式，看起來從一開始就沒有成功過。
- 只替 LinFamily 補標頭不夠：模擬補上後面板能打開並收到選字，但嵌入頁面的登入資料和直接開 LinFamily 是分開的，彈出視窗登入也很可能被隔離設定擋住（從程式和瀏覽器規則推論，未驗證）。
- 不要拿掉這個標頭：`SharedArrayBuffer`（Turso 資料庫）需要它。

## 3. Henry 已決定的事

1. 在 Cozy Reader 裡改名為「**AI 助理**」。Pinky-L 這個名字只留給自家 LinFamily。
2. 想用的人自己申請 Gemini 金鑰，用自己的額度。申請的地方要有清楚的說明、步驟和連結。
3. 家人由 Henry 開通，不用自己申請。
4. 後台要能看到並管理目前所有使用者，Henry 可以選擇把自己的 API 分享給誰。
5. 詞典和翻譯不放回選單，併入助理。
6. 「分享選取的文字」預設就勾好，不用每次同意。
7. 選字選單的外觀維持 PR 41 的樣子，只把「Pinky-L」換成「AI 助理」。

## 4. 建議的做法

兩種設計不用二選一，合起來就是一條規則。伺服器收到問題時依序判斷：

1. 這個人存了自己的金鑰，就用他的。
2. 沒有，但 Henry 有開通，就用 Henry 的金鑰，並計入每天上限。
3. 都沒有，只提供免費翻譯，並顯示「申請自己的金鑰」。

### 複雜度

後台頁面已經存在（`/admin`，`src/services/cozyAdmin.ts`）：會列出登入過的使用者（最多 500 位），也能停用、強制登出、指定 Admin。所以不用從零開始。

| 部分 | 難度 | 說明 |
|---|---|---|
| 後台加「使用站主的 AI」開關 | 小 | 使用者清單多一個欄位，加上 Firestore 規則 |
| 伺服器用 Henry 的金鑰回答，並計次 | 小到中 | 原型已有代理路由和計次，要改成直接呼叫 Gemini |
| 使用者存自己的金鑰，附教學頁 | 中 | 加密儲存、測試金鑰、刪除、錯誤說明 |

建議順序：先做前兩項，家人就能用；再做自備金鑰。每一段可以單獨上線。

### 後台

- 使用者清單每個人多一個「使用站主的 AI」開關，**預設關閉**，只有 Superuser 能改。
- 顯示今天用了幾次。不顯示問了什麼，也不顯示任何人的金鑰。
- 欄位建議放在 `users/{uid}`，例如 `sharedAi: true`。現有規則用 `hasOnly([...])` 限制可改的欄位，要同時更新規則，並確認使用者不能替自己打開。
- `firestore.rules` 是在 Firebase Console **手動發布**的，合併 PR 不會生效。發布時要換掉 `SUPERUSER_EMAILS`，儲存庫是公開的，不要把信箱提交進去。

### 金鑰放哪裡

**Henry 的金鑰**：放在 Worker secret（例如 `COZY_GEMINI_API_KEY`），由 Henry 自己輸入。不要放進後台表單、Firestore 或程式碼。

**使用者自己的金鑰**：在伺服器加密後存進只有伺服器能讀的 Firestore 文件（例如 `aiKeys/{uid}`），跟著帳號走，換裝置不用重貼。
- 照抄 `src/services/cozyDriveVault.ts` 的作法：AES-GCM，用 Worker secret 導出加密金鑰，並綁定 uid。
- 存好後不再傳回瀏覽器，畫面只顯示末 4 碼。提供「測試」「更換」「刪除」。
- 不寫進 log、網址、錯誤訊息或設定同步。
- 替代方案是只存在該裝置的瀏覽器。比較簡單，但每台要重貼，而且 Google 不建議把金鑰放在前端。

### 翻譯

- 先走免費的 Google 翻譯，不需要金鑰：`src/services/translators/providers/google.ts`。2026-12-28 實測英翻繁中、中翻英、英翻日都有回應。
- 這是非官方端點，偶爾可能被限流。失敗時，有 AI 可用的人改用 AI 翻譯，其他人請他稍後再試。
- 目標語言要有中文，外文書預設翻成中文。

### 上限

- 用 Henry 金鑰的人每人每天 50 次（以台灣時間換日），次數是建議值。用自己金鑰的人不設上限。
- 計次放在 Firestore，用 `increment` 一次完成，避免同時送出時算錯。
- 另外請 Henry 在 Google 帳單設定花費提醒。

### 畫面

選字後點「AI 助理」，對話視窗直接打開並解釋選取的文字，下方有翻譯、追問、語音。沒有權限時不要顯示空白或錯誤，改成：

> **翻譯可以直接用。** 想要解釋和討論，需要 Gemini 金鑰。
> 〔申請自己的金鑰〕

設定裡的「AI 助理」頁：

> 狀態：由站主提供，今天還可以問 42 次 ／ 使用自己的金鑰（末 4 碼 ab12）／ 尚未設定
>
> 1. 打開 Google AI Studio 的金鑰頁〔打開〕，用自己的 Google 帳號登入，第一次要同意服務條款。
> 2. 新帳號通常已有一組金鑰；沒有的話按 Create API key。
> 3. 複製金鑰，貼在這裡〔貼上〕〔測試並儲存〕
>
> 金鑰就像密碼，不要傳給別人。免費額度的內容可能被 Google 用來改進產品，也可能有人工審閱，請不要輸入私人資料。

## 5. Gemini 規定（已查證，2026-12-28 查的官方頁面）

部分內容來自網頁快取，實作前請再看一次。

- **申請**：<https://aistudio.google.com/apikey>。新使用者同意條款後，會自動有預設專案和金鑰。[來源](https://ai.google.dev/gemini-api/docs/api-key)
- **金鑰種類**：2026-05-28 起新建的都是 auth key，預設只能用於 Gemini API。沒有設限制的舊式金鑰會被拒絕。金鑰不要放在前端程式。[來源](https://ai.google.dev/gemini-api/docs/api-key)
- **額度**：以「專案」計算，不是以金鑰計算，所以同一個專案多開幾把金鑰不會增加額度。每日次數在太平洋時間午夜重置，台灣時間冬天是下午 4 點、夏天是下午 3 點。官方頁沒有列出免費次數，要到 AI Studio 看。[來源](https://ai.google.dev/gemini-api/docs/rate-limits)
- **價格**：Gemini 2.5 Flash 每百萬 token 輸入 0.30、輸出 2.50 美元，也有免費方案。[來源](https://ai.google.dev/gemini-api/docs/pricing) 我估計每問一次最多約 0.002 美元（假設輸入約 1,000、輸出 650 token）。
- **免費方案的資料**：Google 可能用來改進產品，也可能有人工審閱，並提醒不要送出敏感或個人資料。付費方案不會用來改進產品。[條款](https://ai.google.dev/gemini-api/terms)
- **年齡限制。** 條款要求使用者滿 18 歲，也不允許用在「以未滿 18 歲者為對象，或他們很可能會使用」的網站或 App。[條款](https://ai.google.dev/gemini-api/terms)
- 模型名稱會更換，請放在設定裡，不要寫死。

## 6. 要 Henry 決定的事

1. **未滿 18 歲的使用者能不能用？** 依上面的條款，建議不要替他們開通，他們仍可用免費翻譯。整個 App 是否適用這條限制，也需要 Henry 判斷。LinFamily 的學習功能（例如 `functions/api/learn-coach.js`）也用 Gemini，有同樣的問題。
2. **Henry 的金鑰是免費還是付費方案？** 我看不到。給家人共用時建議用付費方案，內容不會被拿去改進產品。
3. **每人每天 50 次可以嗎？**
4. **自己的金鑰跟著帳號走（建議），還是只存在這台裝置？**
5. **新助理做好之前，線上空白的 Pinky-L 怎麼處理？** 已問過 Henry，2026-12-28 為止還沒有回答。建議先放回免費翻譯、藏起 Pinky-L。先確認 `main` 是否已經改過。

## 7. 可以沿用的原型（沒有合併、沒有上線、沒有開 PR）

我在 Henry 改方向之前，做好了「直接在書裡回答」的版本。全部 18,610 個單元測試通過，也用假的 AI 回答在電腦和模擬手機操作過。真的 AI 回答沒有測過。

**Cozy Reader**：[分支 `claude/project-thread-ccy15n`，commit `f9b4e48b8`](https://github.com/DX04L/cozy-reader/commit/f9b4e48b8)

| 檔案（`apps/readest-app/` 之下） | 怎麼用 |
|---|---|
| `src/services/pinkyAssistant.ts` | 對話視窗接線、免費翻譯、預設分享勾選。可沿用，名稱改成 AI 助理 |
| `src/app/api/cozy/pinky/route.ts` | 驗證登入、每天計次、語音朗讀。改成直接呼叫 Gemini，不再轉給 LinFamily |
| `src/services/cozyDriveVault.ts` 的 `admitLogin` | 確認登入有效且沒被停用。可沿用 |
| `public/pinky-l/assistant.v1.*` | 對話視窗引擎，正本在 `DX04L/Pinky-L`，不要直接改。畫面寫死了 Pinky-L 字樣和頭像，改名時要決定覆寫，或另做一個簡單的視窗 |
| 兩個對應的測試檔 | 可沿用 |

**LinFamily**：分支 `claude/project-thread-ccy15n`，commit `98fc77a`，讓 LinFamily 接受 Cozy Reader 的登入。新方向由 Cozy Reader 自己呼叫 Gemini，**這個改動不需要，不要合併**。

注意：Cozy Reader 分支含有 `pilot/deploy-request.json` 的修改，**合併到 `main` 就會自動部署**。

## 8. 待辦

- [ ] 取得第 6 節的答案
- [ ] Worker secret 加入 Henry 的 Gemini 金鑰（Henry 自己輸入）
- [ ] 後台加「使用站主的 AI」開關，更新 Firestore 規則和規則測試，手動發布
- [ ] 伺服器路由依第 4 節的順序選金鑰，直接呼叫 Gemini，並計次
- [ ] 選單、按鈕、對話視窗、首次說明都改名為「AI 助理」，移除壞掉的嵌入面板
- [ ] 沒有權限時的畫面，和免費翻譯
- [ ] 設定頁：申請教學、測試、儲存、更換、刪除金鑰
- [ ] 測試：未開通、已開通、用完次數、停用帳號、金鑰無效、金鑰額度用完、離線
- [ ] 確認金鑰不會出現在 log、回應、設定同步裡
- [ ] 在正式網站用真的帳號測試，包括手機和從 LinFamily 進入的情況

專案規則：先寫會失敗的測試；檢查深色、電子紙、手機、由右至左的畫面；只手動修改 `zh-TW` 翻譯；合併和部署都要 Henry 同意。
