# 续命节拍 · Breaking Beat

[English](README.md)

![日落露台上，Cindy 等你一起开练](plugin/assets/cover.jpg)

**[在线试玩](https://lonelymoon87.github.io/breaking-beat/)** · [在 Orca 中打开](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat) · [下载 v1.0.0](https://github.com/lonelymoon87/breaking-beat/releases/tag/v1.0.0)

等 Agent 跑任务的工夫，坐着也能松松肩、活动一下手腕。跟 Cindy 或 James 做一段拉伸，想挑战手速就切到五键音游。不用摄像头，免注册，零追踪。

## 从哪儿开始

- **Orca 1.4.324 及以上版本**　打开插件商店的「游戏」分类，搜索 **Breaking Beat**。也可以在[社区插件页](https://www.onorca.dev/plugins/lonelymoon87/breaking-beat)点 **Open in Orca**，核对权限后点「安装」。如果商店还搜不到，macOS 用户可以先下载本地安装包。
- **电脑或手机浏览器**　[点这里直接玩](https://lonelymoon87.github.io/breaking-beat/)。选好曲子再按需加载。首页没声音时，轻点屏幕，或展开 **▾** 打开「背景音乐」。
- **离线玩**　下载[离线单页](https://github.com/lonelymoon87/breaking-beat/releases/download/v1.0.0/breaking-beat-1.0.0-offline.html)，用 Chrome 打开。音乐、教练和场景都在这一个文件里。
- **macOS 本地安装**　将 Orca 装在「应用程序」里，解压 [Mac 安装包](https://github.com/lonelymoon87/breaking-beat/releases/download/v1.0.0/breaking-beat-1.0.0-macOS.zip)。把 `plugin` 文件夹和 `安装并打开.command` 放在同一目录，双击后者。核对指纹和权限，输入 `INSTALL` 安装，输入其他内容即可取消。

## 跟练还是打歌

选把稳当的椅子，给手脚留出活动空间。动作做到舒服的幅度就好，感到不适请停下。

**锻炼模式**　倒数四拍，跟着教练做就行。换招前两拍，屏幕会提示下一个动作。全程不计分，遇到跟不上的地方，暂停后可以分段重练或循环练习。跟完一整首记一次打卡，每天的目标是三次。

**音游模式**　音符进入判定区时，按下对应的键。手机上用拇指轻点屏幕下方的五个打击垫。遇到长条就按住，看到「松」再抬起同一根手指。

| 音符 | ← | ↑ | ● | ↓ | → |
| --- | --- | --- | --- | --- | --- |
| 按键 | ← 或 A | ↑ 或 W | 空格 | ↓ 或 S | → 或 D |

每次 PERFECT 攒一格能量，满 12 格进入 FEVER。漏拍、按错、提前松手或连续空敲两次都会断连。打完看看战报，除了最高连击和单曲最佳成绩，还能找出哪个动作漏拍最多。

按 **M** 静音或恢复声音，按 **Esc** 暂停、继续或关闭菜单。「设置」里可以切换语言、调整按键延迟补偿。「装扮」会分别记住两位教练的穿搭。

## 24 首原创曲目

先选部位，再选节奏，每档都有两首歌。点 **▶** 试听 12 秒，点曲名只选歌、不播放。每首约 **59～99 秒**。「今日推荐」每天换一首，24 天轮完一遍。

| 部位 | 慢速舒展 | 标准跟练 | 快速挑战 |
| --- | --- | --- | --- |
| 肩颈 | 午后暖阳 / 清晨和弦 | 日落节拍 / 涩谷爵士 | 霓虹冲刺 / 霓虹舞池 |
| 核心与盆底肌 | 静心呼吸 / 林间竖琴 | 核心律动 / 落日海岸 | 心跳加速 / 霓虹脉冲 |
| 手臂与手腕 | 伸个懒腰 / 雨后琴声 | 自在摇摆 / 复古放克 | 活力出拳 / 街机派对 |
| 腿部与脚踝 | 轻盈脚步 / 海风轻轻 | 踩着拍子 / 灵魂律动 | 高能踏步 / 热带舞步 |

## 隐私

游戏没有广告和统计追踪，也不调用摄像头。成绩、偏好和打卡记录只保存在本机。进入「设置」点「清空本地记录」，即可删除当前版本的存档。在线版的托管服务会收到加载静态文件所需的常规请求。

Orca 沙箱面板通过 `storage:own` 保存记录，通过 `agent:read` 读取 Agent 状态，在你等待时提醒你活动一下。状态信息只留在内存中，提醒可在设置里关闭。网页版和离线单页都不读取 Agent 状态。

## 本地构建

准备 Node.js 22.12 或更高版本、npm、Google Chrome 和 Orca CLI。跑测试还需要 FFmpeg。最后两步安装器检查和 ZIP 打包在 macOS 上执行。

```sh
npm ci
npm run build
npm test
npm run installer
npm run package
```

构建时会从 [plugin/](plugin/) 恢复缺少的成品素材，不需要原始母带。离线单页、静态网站和 Orca 面板都生成在 `release/` 下。运行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory release/web` 后，可在[本机浏览器](http://127.0.0.1:8080/)预览。另见[曲谱说明](docs/CHARTS.md)。

## 许可与致谢

代码采用 [MIT 协议](LICENSE)开源。24 首原创音频和品牌视觉随本项目免费分发。如改版后另行发布，请使用自己的名称与品牌标识。音乐和场景背景由 AI 辅助创作，第三方依赖的许可声明随 HTML 一并提供。
