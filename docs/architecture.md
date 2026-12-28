# 程式架構

狀態：已實作（v1.12.0）。

遊戲是單一的 `index.html`（Three.js r128，從 cdnjs 載入），同一份檔案同時發布在 claude.ai artifact 和 GitHub Pages（PWA）。不拆檔案、不加打包工具：單一檔案就是部署的形式。

## 原則

> Great architectures are not created by adding more components, but by removing unnecessary dependencies.

加東西之前先問「沒有它會壞什麼」，做完之前先問「現在能刪什麼」。共用的核心程式知道得越少越好。

## 模式規則：`MODE`

故事模式和自由模式共用同一套引擎（城市、破壞、物理、鏡頭）。兩個模式不同的規則各自集中成一組：

- `MODE_BASE`：所有鉤子的預設值，鉤子清單和說明寫在它上方的註解
- `STORY`、`FREE_RULES`：各自覆寫需要的鉤子（同一組 key、同一個順序）
- `setMode(m)`：唯一會改 `MODE` 和 `FREE.active` 的地方，切換時先呼叫舊模式的 `leave()`

共用程式只問 `MODE`，不判斷現在是哪個模式。例如 `destroySphere` 每棟建築問 `MODE.skip` / `MODE.dmg`，`killChunk` 每塊方塊問 `MODE.onVox`。

## 企鵝的能力：`BASE` × 造型 × 成長

企鵝做得到什麼，全部是一組數字，由三個來源相乘：

```
ST（現在的能力） = BASE（基礎） × PENGUINS[造型].stats（造型） × MODE.grow()（成長）
```

| 來源 | 內容 | 誰決定 |
|---|---|---|
| `BASE` | 成年企鵝的數字，也是「有哪些能力」的完整清單 | 一張表 |
| `PENGUINS[k].stats` | 這個造型和基礎不同的地方，只寫倍率，例如 `{chargeTime:.8,jetTime:1.2}` | 造型 |
| `MODE.grow()` | 玩家在這個模式得到的成長：自由模式是技能，故事模式沒有 | 模式 |

- `applyStats()` 是唯一會寫 `ST` 的地方，只在三個來源變動時算一次：換造型（主畫面）、切換模式、買技能或載入關卡
- 招式只讀 `ST`，不知道有造型或技能這回事
- 主畫面和獎勵卡片上的能力說明由 `stats` 自動產生（`statList`），數字和說明不會對不上
- `stats` 寫了 `BASE` 沒有的名稱，遊戲一載入就會報錯
- 招式進化成什麼樣子問 `MODE.form(a)`（1 基本款 … 4 進化三次）：等級和名稱在 `SKILLS[].evo`，形狀在招式自己的函式裡，故事模式永遠是 1
- 傷害的成長留在 `fmDmg`：它還要看打到什麼建築，不是企鵝自己的能力。`BASE.damage` 是給造型用的倍率

改平衡：全部造型一起改 `BASE`，單一造型改 `stats`，技能成長改 `FREE_CFG`。

## 地圖資料：`CITY`

「現在載入的是哪張地圖」是資料，不是規則：`CITIES[CITY_STORY]`、`CITIES[CITY_F1]`、`CITIES[CITY_F2]`，`buildCity` 時載入成 `CITY`（大小、地形、佈局、車子、地圖疊圖）。

- `CITY_BASE` 是所有欄位的預設值和說明；`CITY_FREE` 是自由模式各關共用的部分；每張地圖只寫自己不同的地方
- 地圖大小由 `setGrid(CITY.grid)` 決定，`N`、`HALF` 等數字只有它會改
- `shape` 是地形（海、溪、山、路網、橋、隧道口這類固定裝飾），`fmTerrain()` 照著算，不知道是哪一關
- 會動的東西走的路線（鐵路、山路）是一串點，交給 `trackOf()` 換成「走了多遠 → 在哪裡、朝哪裡」；最後一點接回前面某一點就是環線
- 散裝的建築（貨櫃、新車、塔筒）是一堆整只的東西，不是一整塊：`LOOSE[種類]` 只回答「這個方塊屬於哪一只」，怎麼掉、怎麼翻滾由核心的 `looseCheck()`、`crateOff()`、`crateStep()` 處理，核心不知道那是貨櫃還是車
- 新的街廓寫在 `fill`（分區 → 怎麼蓋一個街廓），固定位置的東西（城牆、地標、飯店）寫在 `fixed`

### 畫面外不畫

建築方塊依街廓分組，看不到的組不畫（`frustumCulled`）。畫面外的方塊變動先記著，等那一組真的畫到時才送進顯示卡（`upload`、`flushDirty`）；測試 `arch/t_cull.py`。

## 事件

- 敵人引擎（警車、坦克、直升機、戰鬥機、砲彈、炸彈）是共用的 `updateEnemies`
- 什麼時候觸發是各模式自己的：故事模式在 `storyEvents`；自由模式是資料表 `FREE_CFG.events.list`（共用）加 `FREE_CFG.stages[n].events`（該關專屬），由 `fmEvents` 執行
- 相關的 MODE 鉤子：`onKill`（打倒敵人的賞金）、`onBlast`（事件目標被打到）、`targetAt`（招式的射線會停在事件目標上）、`night`（夜色）、`mapMarks`（地圖標記）
- 敵人可以帶自己的規則：`feels(hit)` 哪些攻擊算數、`hurt`、`fell`（恐龍用這個接上共用引擎）
- 會動的事件目標寫成 `{cx, cz, yaw, move}`，演出的鏡頭就能跟著它

## 新增一個自由模式關卡

1. 加一筆 `CITIES[CITY_Fn]`（地形、佈局函式）
2. 加一筆 `FREE_CFG.stages[n] = {name, seed, city}`，需要的話加上該關的 `econ`（價格倍率 `price`、個別價格、起始魚）和 `events`（在地事件）
3. 關卡選擇頁的 `FM_READY` 改成 n；`FM_TRY` 是一開始就能進的關卡數，正式版是 1

核心程式不用改。存檔每關帶地圖簽章，改了某關的地圖只會清掉那一關的進度。

## 招式按鍵：`PAD`

右下角按鍵的外觀只由 `PAD` 畫，解鎖、等級、價格都問 `MODE`（`can`、`rank`、`price`），所以它不知道有魚或任務這回事。按下還沒解鎖的招式會呼叫 `MODE.locked(a)`：故事模式提示去做任務，自由模式買下第 1 級（`fmUnlock`）。設計見 [ui.md](ui.md)。

## 其他

- `resetSession()`：每局的暫時狀態（按鍵、運鏡、冷卻、提示…）只在這裡重置，進出模式和重新開始都呼叫它
- 存檔：故事 `pgcity1`、自由 `pgfree1`（格式 v6：每關各自的魚、技能、破壞進度和地圖簽章，`FM.stages[n]`；`fmUse(n)` 切換目前這關）；執行錯誤的最後一筆在 `pgerr`
- 測試：Playwright 無頭瀏覽器，透過 `window.__game` 驅動。重構數值時用 `t_golden`：固定時鐘和亂數，兩個版本做同樣的操作，逐格比對企鵝和每一次打擊
