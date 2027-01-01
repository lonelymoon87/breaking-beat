<p align="center"><a href="README.md">English</a> | 简体中文</p>
<h1 align="center">粉碎节拍</h1>
<p align="center"><strong>跟上节拍，打破久坐。</strong></p>
<p align="center">
  <a href="https://beat.lonelymoon.app/"><img src="https://img.shields.io/badge/在线试玩-beat.lonelymoon.app-B6FA66?style=flat-square" alt="在线试玩"></a>
  <a href="https://www.onorca.dev/plugins/lonelymoon87/breaking-beat"><img src="https://img.shields.io/badge/Orca_插件-收录状态-8173F3?style=flat-square" alt="Orca 插件收录状态"></a>
  <a href="https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.2"><img src="https://img.shields.io/badge/最新版本-v1.0.2-47C7D9?style=flat-square" alt="最新版本 v1.0.2"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/开源协议-MIT-596579?style=flat-square" alt="MIT 开源协议"></a>
</p>

[![粉碎节拍封面](docs/media/cover-zh.jpg)](https://beat.lonelymoon.app/)

等待 Agent 干活的时候太无聊？不用起身，来粉碎节拍跟着 3D 教练锻炼一会吧。

**[打开浏览器直接试玩](https://beat.lonelymoon.app/)**

## 两种玩法

### 锻炼模式

跟随节拍和教练的动作示意直接动起来吧。

[![Cindy 在日落露台带练手臂动作](docs/media/demo-workout-zh.gif)](https://beat.lonelymoon.app/)

### 音游模式

跟随节拍按键，向高连击和 FEVER 冲击吧。

[![James 在霓虹天台带打五键音游](docs/media/demo-rhythm-zh.gif)](https://beat.lonelymoon.app/)

## 主要特性

- 四个锻炼部位、三档难度，工作间隙也能无痛锻炼。
- 两位 3D 教练，服装、配饰自由搭配，三个场景随时切换。
- 锻炼模式和音游模式，两种玩法随心选择。
- 一键静音、切屏自动暂停，插件形式还能根据 Agent 状态提醒开练。
- 纯本地记录锻炼时长、热力日历与历史战报，零账号、零追踪。

## 界面截图

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-home-zh.jpg" width="100%" alt="首页选区与试听"><br>首页选区与试听</td>
    <td width="50%" align="center"><img src="plugin/assets/shot-workout-zh.jpg" width="100%" alt="大字动作卡与换招预告"><br>大字动作卡与预告</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-coach-style.jpg" width="100%" alt="教练穿搭与场景切换"><br>教练穿搭与场景切换</td>
    <td width="50%" align="center"><img src="docs/media/shot-stats-zh.jpg" width="100%" alt="锻炼时长与热力记录"><br>锻炼时长与热力记录</td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-rhythm-zh.jpg" width="100%" alt="桌面五键音游"><br>桌面五键音游</td>
    <td width="50%" align="center"><img src="docs/media/shot-recaps-zh.jpg" width="100%" alt="打卡与结算战报"><br><a href="docs/media/poster-workout-zh.png">打卡</a>与<a href="docs/media/poster-zh.png">结算战报</a></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/media/shot-mobile-rhythm.jpg" width="240" alt="手机五拇指打击垫"><br>手机五拇指打击垫</td>
    <td width="50%" align="center"><img src="docs/media/shot-orca-wait.jpg" width="240" alt="Orca 侧栏提醒"><br>Orca 侧栏提醒</td>
  </tr>
</table>

## 怎么玩

1. **网页版**：电脑或手机打开 [beat.lonelymoon.app](https://beat.lonelymoon.app/)，即点即玩。
2. **Orca 插件**：在 Orca 插件商店「游戏」区搜索 **Breaking Beat**，查看 [收录状态页](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat)，或到 [Releases](https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.2) 下载 macOS 插件安装包。

## 曲目一览

四个部位、三档难度，共 24 首原创曲目，单曲长度 59 到 99 秒。

| 部位 | 慢速舒展 | 标准跟练 | 快速挑战 |
| --- | --- | --- | --- |
| 肩颈 | 76 BPM | 92 BPM | 104 BPM |
| 核心与盆底肌 | 72 BPM | 96 BPM | 104 BPM |
| 手臂与手腕 | 76 BPM | 96 BPM | 116 BPM |
| 腿部与脚踝 | 80 BPM | 92 BPM | 104 BPM |

## 隐私与构建

记录页可导出、导入本地备份。全部数据只保存在本机，不开摄像头、无统计埋点，Orca 面板仅申请 `storage:own` 与只读的 `agent:read` 权限。

基于 Three.js、Blender 连续蒙皮与 Web Audio 构建，拍点规范见 [曲谱说明](docs/CHARTS.md)。

```sh
npm ci && npm run build && npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory release/web
```

## 开源协议

源码采用 [MIT 协议](LICENSE) 开源。音乐与演播室背景使用 AI 辅助制作，第三方许可声明随 HTML 产物一并分发。
