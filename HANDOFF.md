# Cozy Reader 交接（正本）

更新：2027-01-01｜本次變更基底：`main` @ `e5d63756`（前次已部署版本見第 5 節）｜給任何接手的 AI

這份是目前狀態的正本。`docs/AI-EBOOK-PILOT.md` 是開發日誌，`core-ai/` 內較早的檔案是當時的紀錄；有衝突時以本檔為準。本 repo 是**公開的**：不要寫入 email、金鑰、個人資料。

## 1. 開工步驟

1. 讀完本檔，再讀 `apps/readest-app/AGENTS.md`、`LESSONS.md`、`.agents/rules/`。
2. 只讀這次任務需要的文件（第 8 節）。
3. 核對最新的 `main`、open PR 和第 5 節是否已經改變。
4. 先回報：讀了什麼、目前狀態、建議的下一步。**等 Henry 同意再動手。**

## 2. 目的

Cozy Reader 是給 Henry 和家人用的私人閱讀器，親友只是順便；不商業化。書在手機和電腦都能接著讀，聖經是書庫裡的「一本書」，譯本在書內切換。它是 [Readest](https://github.com/readest/readest) 的 fork（AGPL，要保留授權與原始碼連結）。

畫面的參考順序：Google Play Books 為基底，聖經部分參考 YouVersion。

## 3. 架構

| 部分 | 位置或做法 |
|---|---|
| 正式站 | <https://cozy-reader.darren710404.workers.dev>（Cloudflare Worker `cozy-reader`，設定在 `apps/readest-app/wrangler.pilot.toml`） |
| 程式 | `apps/readest-app/`，Next.js 16；同一份程式也能包成 Tauri App，但目前只部署網頁版 |
| 閱讀引擎 | submodule `packages/foliate-js`（clone 要帶 submodules） |
| 登入 | 自己的 Firebase 專案，Google 登入。`src/services/cozyAccount.ts`、`cozySession.ts` |
| 資料 | Firestore `users/{uid}` 之下的 `files`、`folders`、`trash`、`notes`、`plans`；規則在 `cozy-firebase/firestore.rules` |
| 書的檔案 | 存在每個人自己的 Google Drive，不在我們的伺服器。`cozyDriveVault.ts`、`cozyDriveConnect.ts` |
| 後台 | `/admin`：使用者清單、停用、強制登出、信任網站。`cozyAdmin.ts` |
| 嵌入 LinFamily | LF 用 iframe 開啟並交付登入：`cozyHost.ts`、`cozyEntry.ts`、`/api/cozy/entry`；LF 端說明在 `DX04L/LinFamily` 的 `cozy-auth/README.md` |
| 聖經 | 8 個譯本，各是一份 EPUB（`public/bible/`），用一般閱讀器開啟。`src/services/bible/` |
| 閱讀計劃 | `src/services/readingPlan/`、`src/app/join/`、`src/data/readingPlans/` |

容易踩到的地方：
- 所有頁面（`/auth` 除外）都送 `Cross-Origin-Embedder-Policy: require-corp`。本機資料庫需要它，不要拿掉；代價是沒有對應標頭的外部頁面嵌不進來。
- 在 LF 框裡和直接開啟，瀏覽器的儲存空間是分開的。
- `cozy.` 開頭的 localStorage key 由同一瀏覽器的所有帳號共用，個人資料不要用這個開頭。
- 重建聖經 EPUB 會改變 `fileHash`，變成另一本書，舊筆記留在舊書上。
- 上游 Readest 的雲端、付費、遙測在私人模式下是關閉的，不要接回去。

## 4. 測試與部署

環境：Node 24、pnpm、完整 submodules。在 `apps/readest-app/` 執行：

```bash
pnpm install --frozen-lockfile && pnpm setup-vendors
pnpm dev-web                      # 本機開發
pnpm test --run <測試檔>           # 只跑相關測試
pnpm test                         # 整套單元測試，約 5 分鐘
pnpm lint                         # biome + tsc
```

- push 前的 hook 會跑整套單元測試、lint 和格式檢查。
- 畫面改動要看 1280×800 和手機尺寸、深色、電子紙（e-ink）、由右至左。
- 新的介面文字走 i18n；只手動改 `zh-TW`。
- 改 Firestore 規則時，照 `cozy-firebase/README.md` 跑規則測試。

**部署：** `main` 上的 `pilot/deploy-request.json` 一有變更就會自動部署（`.github/workflows/pilot-deploy.yml`，約 5 到 10 分鐘）。所以在 PR 裡改這個檔，等於「合併就上線」。沒改這個檔的合併不會部署。

1. 開 PR，在說明寫清楚合併會不會部署。
2. **合併和部署都要 Henry 當次同意。**
3. 部署後在正式站實際確認，再回報。
4. 退回：把出問題的 PR revert，並在同一個 PR 更新 `deploy-request.json`。

**Firestore 規則是手動發布的：** 合併不會生效，要由 Henry 在 Firebase Console 發布。Superuser 的 email 只在 Console 填入，不要 commit。

Worker 變數（可選）：`COZY_AI_MODELS`，逗號分隔，Gemini 換模型時用，不必改程式。

Worker secrets（只列名稱，值在 Cloudflare）：`COZY_FIREBASE_SERVICE_ACCOUNT`、`COZY_GOOGLE_CLIENT_SECRET`（也用來加密 AI 金鑰，更換後大家要重貼一次金鑰）、`COZY_MICROSOFT_CLIENT_SECRET`（OneDrive 目前停用）。

## 5. 狀態與未完成清單

### 驗證狀態（2026-12-28）

| 項目 | 已驗證 | 還沒驗證 |
|---|---|---|
| 閱讀計劃、邀請連結（PR #40，已上線） | 單元測試；正式站用模擬手機走過加入、打勾、開經文 | 真手機、LINE |
| 計劃進度存到帳號（PR #42，已上線；`plans` 規則 Henry 已發布） | 規則測試、模擬資料庫的兩裝置合併；正式站的未登入流程 | 真的 Google 帳號、兩台真裝置 |
| 閱讀畫面、捏合快速滑頁、首頁選單（PR #34、#35、#37、#39，已上線） | 單元測試；正式站用電腦和模擬手機操作過 | 真手機的手感 |
| 統一 Aa 閱讀設定（2027-01-01） | 96 項相關單元測試；Chromium 7 項色票對比、280–560px、LTR/RTL 檢查；TypeScript、變更檔格式檢查 | 完整 CI、正式站及設備實機驗收；合併不等於部署 |
| 選字選單（PR #41，已上線） | 正式站確認顏色、劃線、刪除劃線正常 | — （其中的 Pinky-L 已確認是壞的） |
| 登入、Drive 同步、從 LF 進入（PR #20 到 #38，已上線） | 單元測試、模擬的登入與 Drive；正式站未登入時經文卡只出現一次 | 真帳號的跨裝置檔案同步 |
| AI 助理與自備 Gemini 金鑰（2027-01-02） | 單元測試（金鑰加密、帳號隔離、刪除、不外洩）；Chromium 電腦和手機尺寸，用假的 AI 回答 | 真的 Gemini 金鑰和回答、真帳號、真手機 |
| 首頁選單合併（2027-01-02） | 單元測試；Chromium 電腦和手機尺寸 | 真手機 |

**舊的 AI 助理試作在分支 `claude/project-thread-ccy15n`，已被內建的 AI 助理取代。裡面改了 `pilot/deploy-request.json`，合併到 `main` 就會自動部署。** 不要直接合併；`DX04L/LinFamily` 的同名分支也不要合併。

### A. 等 Henry 在真的裝置或帳號上確認

沒有真的 Google 帳號或手機可用，所以這些只在模擬環境測過：

- [ ] 閱讀計劃跟著帳號：電腦勾一章，計劃頁底部顯示「已存到你的帳號」，手機登入後也看得到（PR #42）。
- [ ] 書的檔案同步：電腦連好 Google Drive、書庫開著約一分鐘後，手機看得到同一本書（PR #38）。
- [ ] 從 LF 進入時，等待用的經文卡只出現一次（PR #38、LinFamily PR #355）。
- [ ] 手機兩指捏合：書頁縮小、快速滑頁是否順暢（PR #34、#35）。
- [ ] 邀請連結在 LINE 裡打開是否正常（PR #40）。

### B. 已知問題

- [x] 選字選單裡的 Pinky-L 打開是空白的。2027-01-02 起由內建的「AI 助理」取代，不再嵌入 LinFamily。
- [ ] GitHub 的 `build_web_app`（網頁 e2e）在 `main` 上長期失敗，不是單一 PR 造成的，但它因此擋不住真正的問題。
- [ ] 部署後的 `deployed guest smoke` 也失敗：4 項都等不到畫面元素而逾時（2026-12-28）。原因還沒查，可能是測試沒跟上新畫面，也可能是真的問題。
- [ ] 手機的「A」面板底部會露出一絲內文，原因未查。
- [ ] 首頁用深色主題配淺色背景圖時，書名不清楚。
- [ ] 快速滑頁拖到很遠的地方，會先空白約 0.5 秒，詩篇約 2 秒。「滾動」模式、直排書和 PDF 沒有縮小效果。

### C. 接下來要做的

1. **AI 助理第二段**：在 `/admin` 讓 Henry 把自己的 Gemini 額度開給指定的人（每日次數上限、`sharedAi` 欄位與 Firestore 規則）。共用引擎已支援，`src/services/cozyAiKeys.ts` 目前固定為關閉。見 [AI 助理計畫](core-ai/AI-ASSISTANT-20261228.md)。
2. **閱讀計劃的進度 API、加入時的分享開關、退出活動**：2027-02-01 活動開始前需要。規格見 [閱讀計劃規格](core-ai/READING-PLANS-20261228.md)。
3. 匯入其他閱讀計劃（JSON 或貼上文字）。
4. 活動頁：**另開專案，不做在 Cozy Reader 裡。**
5. 十項 Readest 內建功能，要和 Henry **逐項**討論去留。Henry 還沒決定，在那之前都保留。建議：
   - 保留在「閱讀工具」：自動捲動、即時繪圖、並排閱讀（聖經除外）。
   - 只留在設定或書庫：快速操作、閱讀統計與生字簿。
   - 藏起入口、保留程式：段落模式、快讀模式、文字校對、有聲書配對、側欄圖釘。
6. 較早的需求，尚未排程：筆記跟著經節走而不分譯本、NIV 等需要授權的譯本、按需 OCR、Hymn 模組。原文在私人 repo `DX04L/ideas-incubator` 的 `apps/ai-ebook-reader/TODO.md`；那份的進度欄已過期，只當需求來源。

## 6. 已經決定的事（不要自行改回）

| 決定 | 沒有採用的做法與原因 |
|---|---|
| 書庫只有一本聖經，用一般閱讀器開啟 | 獨立的聖經畫面：會有兩套筆記 |
| Cozy Reader 有自己的 Firebase 專案和 Google 登入 | 共用 LF 的資料庫：權限會混在一起 |
| 書的檔案放使用者自己的 Google Drive | 放我們的伺服器：成本與版權風險 |
| 目前只提供 Google Drive，OneDrive 關閉 | 要恢復時，在部署 workflow 填回 app ID |
| 預設信任 LF 的登入；其他網站要 Superuser 加入 | 每次手動加入 LF |
| 在 LF 登出，也會登出框裡的 Cozy Reader；直接開啟的不受影響 | — |
| 一個功能只留一個入口；書裡和首頁都用三條線圖示 | — |
| 閱讀畫面上方的搜尋預設搜本書，可切換到書庫 | 預設搜書庫 |
| 首頁主題與背景保留既有獨立設定；聖經及一般書籍共用「Aa」閱讀設定（四款快速主題：白、紙張、黑、自動；環境光支援裝置保留；自訂配色與進階功能在 Theme 設定） | 手機另設顏色面板：與 Aa 重複 |
| 選字選單：6 個粉色、螢光／底線／波浪、筆記、複製、翻譯、比較（只在聖經）、AI 助理。翻譯免金鑰，比照 Google Play 圖書一鍵可用 | 詞典、搜尋各占一行 |
| 首頁選單：「首頁外觀」含主題、版面、背景；「分組與排序」含書架。有書時只用上方「＋」匯入 | 主題和版面分兩處；書架上再放一個大「＋」 |
| 「劃線與註解」（側欄）和「讀書筆記」（自由書寫）分開 | 合併：兩者的內容不同 |
| 活動用邀請連結加入；分享預設開啟，可當場關掉 | plugin（外來程式可能碰到帳號）；所有人自動分享（沒參加的人也被公開） |
| 自己開始讀計劃的人不分享進度 | — |

## 7. 和 Henry 合作的規則

- 用繁體中文、簡短回覆。每次說明：做了什麼、怎麼驗證、**沒驗證什麼**、需要他決定什麼。
- 先對齊目的和方向再動手；重大選擇給建議、選項和取捨，由他決定。
- 沒有要求的功能、改名、刪除，先問。畫面改動先給示意圖，同意後再一次改完。
- 同一個修法失敗兩次就停下來，重新找證據。
- 沒有實際跑過的，不要說通過。
- 完成一段工作後，更新本檔第 5、6 節和「核對版本」，讓下一位能接手。

## 8. 依任務再讀的文件

| 任務 | 文件 |
|---|---|
| 登入、Drive、後台、規則 | `apps/readest-app/cozy-firebase/README.md` |
| AI 助理 | `core-ai/AI-ASSISTANT-20261228.md` |
| 閱讀計劃、進度 API | `core-ai/READING-PLANS-20261228.md` |
| 聖經 | `docs/AI-EBOOK-PILOT.md` 的 2026-12-24 一節 |
| 測試 | `apps/readest-app/docs/testing.md` |
| 本機預覽 | `docs/AI-EBOOK-LOCAL-PREVIEW.md` |
| Readest 架構 | `apps/readest-app/docs/architecture.md` |
| 跨專案規則 | 私人 repo `DX04L/core-AI` 的 `catalog/CORE.INDEX.CONTEXT-ROUTING.000004.md` |
