# Pitchwing｜哼唱飛行

[直接玩 Pitchwing](https://youchenlee.github.io/pitchwing/)

用哼唱控制小鳥的高度，穿越石柱、收集音符。遊戲以原生 JavaScript、Canvas 和 Web Audio API 製作，無須安裝套件或建置。

## 玩法

1. 按「開始哼唱」，允許使用麥克風。
2. 用舒服的音高哼約一秒，讓小鳥記住中央位置的基準音。
3. 在試飛區哼高音上升、低音下降。短暫換氣時會先維持高度，再緩緩下降。
4. 按「開始飛行」。穿過石柱得 1 分，並吃到音符則共得 3 分。連續收集 5 個音符可補一顆心，滿心時額外得 5 分。

也能選擇觸控或鍵盤，點畫面或按空白鍵拍翅。按 P 或 Esc 暫停。

音高辨識在瀏覽器內完成，不儲存或上傳聲音。最高分和音效設定保存在目前瀏覽器。

## 本機執行

在儲存庫根目錄啟動靜態伺服器。

```sh
python3 -m http.server 8000 --directory docs
```

以同一台裝置開啟 [localhost](http://localhost:8000/)。在手機上遠端使用麥克風時，請使用 HTTPS 網址。

## 測試

使用 Node.js 22.7 以上版本執行測試。

```sh
node --test tests/flight.mjs
```

## 部署

遊戲原始碼位於 `main` 分支的 `docs/`，測試位於 `tests/`。GitHub Pages 從 `gh-pages` 分支的根目錄發布。更新遊戲時，將 `docs/` 內的所有檔案（含 `.nojekyll`）同步至該分支的根目錄。
