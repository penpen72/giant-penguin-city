# 程式架構

狀態：已實作（v1.10.0）。

遊戲是單一的 `index.html`（Three.js r128，從 cdnjs 載入），同一份檔案同時發布在 claude.ai artifact 和 GitHub Pages（PWA）。不拆檔案、不加打包工具：單一檔案就是部署的形式。

## 原則

> Great architectures are not created by adding more components, but by removing unnecessary dependencies.

加東西之前先問「沒有它會壞什麼」，做完之前先問「現在能刪什麼」。共用的核心程式知道得越少越好。

## 模式規則：`MODE`

故事模式和自由模式共用同一套引擎（城市、破壞、物理、鏡頭）。兩個模式不同的規則各自集中成一組：

- `MODE_BASE`：所有鉤子的預設值，鉤子清單和說明寫在它上方的註解
- `STORY`、`FREE_RULES`：各自覆寫需要的鉤子（同一組 key、同一個順序）
- `setMode(m)`：唯一會改 `MODE` 和 `FREE.active` 的地方，切換時先呼叫舊模式的 `leave()`

共用程式只問 `MODE`，不判斷現在是哪個模式。例如 `destroySphere` 每棟建築問 `MODE.skip` / `MODE.hard`，`killChunk` 每塊方塊問 `MODE.onVox`。

## 地圖資料：`CITY`

「現在載入的是哪張地圖」是資料，不是規則：`CITIES[CITY_STORY]`、`CITIES[CITY_F1]`，`buildCity` 時載入成 `CITY`（佈局、地形、車子、地圖疊圖）。

## 事件

- 敵人引擎（警車、坦克、直升機、戰鬥機、砲彈、炸彈）是共用的 `updateEnemies`
- 什麼時候觸發是各模式自己的：故事模式在 `storyEvents`；自由模式是資料表 `FREE_CFG.events.list`（共用）加 `FREE_CFG.stages[n].events`（該關專屬），由 `fmEvents` 執行
- 相關的 MODE 鉤子：`onKill`（打倒敵人的賞金）、`onBlast`（事件目標被打到）、`night`（夜色）、`mapMarks`（地圖標記）

## 新增一個自由模式關卡

1. 加一筆 `CITIES[CITY_Fn]`（地形、佈局函式）
2. 加一筆 `FREE_CFG.stages[n] = {name, seed, city}`，需要的話加上該關的 `econ`（價格、起始魚）和 `events`（在地事件）
3. 關卡選擇頁的 `FM_READY` 改成 n

核心程式不用改。存檔每關帶地圖簽章，改了某關的地圖只會清掉那一關的進度。

## 招式按鍵：`PAD`

右下角按鍵的外觀只由 `PAD` 畫，解鎖、等級、價格都問 `MODE`（`can`、`rank`、`price`），所以它不知道有魚或任務這回事。設計見 [ui.md](ui.md)。

## 其他

- `resetSession()`：每局的暫時狀態（按鍵、運鏡、冷卻、提示…）只在這裡重置，進出模式和重新開始都呼叫它
- 存檔：故事 `pgcity1`、自由 `pgfree1`（格式 v4：每關各自的魚、技能、破壞進度和地圖簽章，`FM.stages[n]`；`fmUse(n)` 切換目前這關）；執行錯誤的最後一筆在 `pgerr`
- 測試：Playwright 無頭瀏覽器，透過 `window.__game` 驅動
