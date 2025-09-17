Double Pendulum (二重振り子)

二重振り子のシミュレーションと軌跡描画を行う Web アプリです。Lit（Web Components）+ Vite + TypeScript。

セットアップ

```
npm install
```

開発起動

```
npm run dev
```

- ブラウザで `http://localhost:5173` を開きます

ビルド & プレビュー

```
npm run build
npm run preview
```

- プレビューは `http://localhost:4173` で起動します

使い方

- 画面右側のスライダーで「長さ/質量/重力/減衰/速度倍率」を調整
- 「開始/停止」でシミュレーションの再生/一時停止
- 「リセット」で角度・速度を初期値に戻す
- 「軌跡クリア」で描画された軌跡のみ消去
- Canvas をクリックしても開始/停止のトグルが可能

実装概要

- 数値積分: 4次のルンゲ＝クッタ法（RK4）
- 減衰: 速度項に対して指数的に減衰を適用
- 軌跡: 第2振り子の位置履歴を最大 ~4000 点まで保持し描画
- レイアウト: Lit コンポーネント（`<double-pendulum-app>`）で UI と Canvas を構成

ライセンス

MIT

