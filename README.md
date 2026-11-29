[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jgui30335-ctrl/physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/jgui30335-ctrl/physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# 积木工坊 · Block Workshop

一个 2D 物理沙盒：搭积木、造桥、造车、拆塔，都能玩。

自研 Verlet 物理引擎（质点 + 约束 + 圆碰撞 + 地面摩擦），搭的东西会塌、会断、会飞。工具栏里有木块、木板、铁块、圆球、轮子、绳索、橡皮擦，四个玩法：

- **自由搭建**：随便搭，搭多高都行，塌了再来。
- **搭桥**：在 540–740 的缺口上架桥，让钢球撑住 3 秒。
- **造车**：拼一辆车，开到旗子那里。
- **拆塔**：3 颗炸弹，把塔炸倒。

## 本地运行

```sh
node serve.ts
# 打开 http://localhost:8080
```

打包交卷（生成 `dossier.json`）：

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## 截图摆拍

每张截图对应一个 `?shot=` 地址，打开后摆好场景，画好后置 `window.__shotReady = true`：

| 截图 | 地址 |
| --- | --- |
| 1-cover.jpg | `?shot=cover`（1280×800） |
| 2-collapse.jpg | `?shot=collapse`（1280×800） |
| 3-bridge.jpg | `?shot=bridge`（1280×800） |

参赛页面：https://make.fun/bounty/best-physics-sandbox-game-20261129-0300
