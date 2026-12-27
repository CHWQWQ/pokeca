# 卡牌圖鑑：寶可夢集換式卡牌介紹網站

## 專題主題
以「寶可夢集換式卡牌（PTCG）」為主題的多頁式互動網站。新手可以在這裡認識卡牌和對戰規則，玩家可以查卡、看比賽環境的主流牌組，還能自己組一副 60 張的牌組。

## 設計理念
整體是深色、紫色系的介面，卡片圖本身就很鮮豔，用深色背景襯托。版面是「左側導覽列 + 上方標題列 + 深色面板」的儀表板風格，各頁共用同一套元件，風格一致。手機版把導覽列收成漢堡選單。

## 怎麼打開
雙擊資料夾裡的 `啟動網站.bat`：會在本機啟動網站（<http://127.0.0.1:8800/>）並自動打開瀏覽器，關掉黑色視窗就停止。電腦沒有 Python 的話，會改成直接用瀏覽器打開 `index.html`。這個網址只有在自己電腦上、網站啟動時才打得開。Mac 不能用 `.bat`，直接用 Chrome 打開 `index.html` 就好。

## 頁面
- `index.html` 首頁：開場動畫、背景影片、統計、功能介紹、最新卡包
- `guide.html` 遊戲介紹：實戰擺放的對戰墊、開局步驟、回合流程、一套牌的組成、真卡對話框標註、官方賽事規定（資料由 tools/build_rules.py 從官網整理）
- `cards.html` 卡牌資料庫：14,701 張卡，可依卡包、種類、屬性、HP、特性、獎賞、標記篩選
- `decks.html` 牌組環境：牌組推薦（依屬性與風格挑 3 副）；牌組類型做成卡圖磚塊，點進去看平均化牌組（使用率過半的卡、取平均張數）、入賞統計、流派與 ACE SPEC 分布，可複製平均牌組代碼或帶入組牌；牌組頁裡列出這週每一副入賞牌組（日本城市聯盟賽，資料來自 pokeca.gg 構築倉庫，`js/data/decklib.js` 由 `tools/build_decklib.py` 產生），可依名次、流派、組別篩選，點開看完整 60 張卡表；不屬於任何牌組類型的放在「其他」（網址 `?deck=牌組名` 可直接分享）
- `build.html` 組牌：點選或拖曳加入，即時檢查 60 張、同名 4 張、ACE SPEC 等規則；牌組代碼分享與讀取（代碼在瀏覽器裡編碼，不經過伺服器）
- `battle.html` 線上對戰：開房間拿 6 碼房號、對手輸入房號（或打開邀請連結）加入，用自己組的牌組或牌組代碼對戰。手動桌面形式：抽牌、出牌、進化、附加能量、傷害指示物、特殊狀態、擲硬幣、拿獎賞卡都由玩家操作並同步給對手，程式不判定招式效果；選招式攻擊時對手畫面會跳出傷害讓對手確認，拿獎賞卡和整批處理手牌前會先警告。兩台電腦用 WebRTC 直接連線（[PeerJS](https://peerjs.com/)，配對時會用到它的公用伺服器），對戰內容不會存在任何伺服器上
- `contact.html` 意見反饋：反饋表單（文字、Email、下拉選單、日期、核取方塊、星等單選、文字區），含即時驗證與送出紀錄

## 技術亮點
- HTML5 語意化標籤（header、nav、main、section、article、aside、footer），原創背景影片 `<video>`
- CSS Grid + Flexbox 排版；CSS 變數管理色彩與字體；三種尺寸的 RWD；毛玻璃（backdrop-filter）標題列
- transition / @keyframes 微互動：按鈕光澤、卡片 3D 傾斜閃光、頁面浮出動畫
- 原生 JavaScript：卡片資料存在 JS 陣列並動態產生圖卡；詳情彈窗含上一張／下一張；Intersection Observer 捲動浮出與分批載入；回到頂部浮動按鈕；組牌拖曳（Drag & Drop）；Web Audio 即時合成的互動音效與原創背景音樂（不用音檔，側欄可分別開關，換頁時從同一小節接著放）；localStorage 儲存牌組與反饋紀錄

## 遇到的困難與解決
1. **資料太大**：卡片資料原本有 22MB，一次載入很慢。改成約 0.8MB 的精簡索引負責篩選，詳細資料拆成小檔，點開卡片才載入。
2. **一萬多張卡一次畫出來會卡頓**：用 Intersection Observer 分批產生，捲到底才補下一批。
3. **用 file:// 直接開網頁時讀不到 JSON**：資料改存成 JS 檔（`window.CARDDB = …`），用 `<script>` 載入。
4. **整個網站 1.8GB，壓不成 zip、也放不上 GitHub Pages**：用 `tools/shrink_cards.py` 把 14,701 張卡圖縮成寬 480px 的 webp，降到約 0.6GB，畫面上看不出差別；不需要的頁面也不再載入牌組資料。
5. **卡片傾斜角度失控**：原因是 `forEach(addTilt)` 把陣列索引當成角度參數傳進去，改成 `forEach(c => addTilt(c))` 並限制角度。

## 檔案結構
```
index.html … contact.html
css/reset.css, css/style.css
js/main.js（共用）、js/home.js、cards.js、build.js、meta.js、guide.js、contact.js、intro.js
js/data/cards.js、js/data/cards/*.js、js/data/decks.js、js/data/decklib.js、js/data/products.js
assets/images/（logo、卡片縮圖、卡包圖）、assets/videos/hero-bg.mp4
tools/（把爬蟲資料轉成網站資料的 Python 腳本）
```

## 資料來源與著作權
卡片資料與圖片來自寶可夢集換式卡牌遊戲官方網站（繁體中文版），牌組統計來自 pokeca.gg。卡片圖片與文字的著作權屬於 The Pokémon Company 及相關權利人，本網站為非商業的學習作品。開場動畫、背景影片與對戰墊皆為原創。
