# 24 小时动态壁纸 · 24h Dynamic Wallpaper

[简体中文](#中文) · [English](#english)　|　[下载技能包 · Download ZIP](./24h-dynamic-wallpaper.zip?raw=1) · [演示 · Demo](https://daylight-wallpaper.xhengxxxx.chatgpt.site/#demo)

![城上星月，18:15。雪山、城市与阳台上的茶几。CityMoon at 18:15, looking past a coffee table toward the city and a snowy peak.](./citymoon.webp)

## 中文

给 ChatGPT 一句话或一张照片，让同一个场景从清晨走到深夜。每次只问一个问题，先看一张样图。等你满意了，再选一天换几张。

上图是《城上星月》的 18:15，一天 96 张中的一张。想看这座城市怎样在一小时内走过四季，可以打开[制作笔记里的四季预览](https://liuhe.ng/zh/blog/24-hour-wallpaper#citymoon)。

### 安装与使用

1. [下载 24h-dynamic-wallpaper.zip](./24h-dynamic-wallpaper.zip?raw=1)。这个文件可以直接用于导入。GitHub 的 **Code → Download ZIP** 包含整个仓库。导入前可查看[技能说明](./skill/SKILL.md)和[脚本](./skill/scripts/)。
2. 如果你的 ChatGPT 工作区开放了技能上传，在「插件 → 技能 → 添加」选择从电脑上传，按界面提示导入技能包或解压后的同名文件夹。[官方说明](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)
3. 在新对话里选择「24 小时动态壁纸」，用中文或英文描述场景。也可以上传一张你有权使用的照片。

> 帮我做一套电脑动态壁纸。我想坐在海边的小站里，看最后一班列车经过灯塔。一次问我一个问题，先让我看看傍晚的样子。等我满意了，再问我一天换几张。

没有上传入口也可以直接试用这段提示词。图片生成与文件导出取决于当前对话可用的工具和额度。

### 画面与时间

- 告诉它屏幕的实际像素和方向。超宽屏、竖屏或多屏可以先核对裁切范围。
- 保持机位和建筑轮廓，随时间改变天光、季节、天气、车流或桌上物件。可以逐张创作，也可以用少量画面过渡。
- 一天可选 4、12、24、48、96 张，或自定义整分钟等距间隔。可选指针钟、数字钟或七段数码钟。钟面随图切换，每 15 分钟换图时，18:29 仍显示 18:15。

| 设备 | 交付内容 |
| --- | --- |
| macOS | 带时间索引的动态 HEIC，在墙纸设置中选择动态模式。 |
| Windows 10 / 11 | 按时间命名的图片，可选 PowerShell 定时任务，附启用和移除方法。 |
| Ubuntu GNOME | 按本地时间切换的 ZIP，支持暂停、继续和恢复原壁纸。 |
| iPhone、iPad、Android | 按时刻命名的图片，定时切换取决于设备和自动化设置。 |

[中文体验页](https://daylight-wallpaper.xhengxxxx.chatgpt.site/)提供「海岸列车」四张示例及各系统安装与恢复说明。下载技能包不会更改桌面。先查看脚本，再决定是否在设备上启用。

**中文文档**　[工作流程](./skill/SKILL.md) · [设计向导](./skill/references/design.md) · [导出手册](./docs/zh/export.md) · [技能源码](./skill/)

## English

Start with a sentence or a photo. Create a wallpaper in ChatGPT that follows the same scene from morning to night. Answer one question at a time, review a single image, then choose how often the scene changes.

The preview shows CityMoon at 18:15, one of 96 images in a day. [Try the four seasons in one hour](https://liuhe.ng/en/blog/24-hour-wallpaper#citymoon) to see what changes on the roof and the coffee table.

### Install and use

1. [Download 24h-dynamic-wallpaper.zip](./24h-dynamic-wallpaper.zip?raw=1) to import the skill. GitHub’s **Code → Download ZIP** contains the entire repository. Review the [workflow](./docs/en/SKILL.md) and [scripts](./skill/scripts/) before importing.
2. If your ChatGPT workspace supports skill uploads, open **Plugins → Skills → Add** and choose the upload option. Follow the prompts to import the ZIP or its extracted folder. [ChatGPT help](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)
3. Open a new chat, select **24 小时动态壁纸** (24h Dynamic Wallpaper), and describe your idea in English or Chinese. You can also upload a photo you have permission to use.

> Make a dynamic wallpaper for my desktop. I’d like to sit at a little seaside station and watch the last train pass a lighthouse. Ask me one question at a time. Show me the evening view first. Once I like it, ask how many images I want in a day.

You can try this prompt even if your workspace has no upload option. Image generation and file export depend on the tools and usage limits available in your chat.

### Scene and timing

- Give the screen dimensions in pixels and the orientation. Check the framing for ultrawide, portrait or multiple displays before creating the full set.
- Keep the camera position and skyline consistent while lighting, seasons, weather, traffic or objects on the table change. Design individual frames or blend a smaller set of images.
- Choose 4, 12, 24, 48 or 96 images per day, or another evenly spaced schedule in whole minutes. An optional analog, digital or seven-segment clock changes with each image. On a 15-minute schedule, the clock still reads 18:15 at 18:29.

| Device | Output |
| --- | --- |
| macOS | A timed HEIC file. Choose dynamic mode in Wallpaper settings. |
| Windows 10 / 11 | Time-labeled images and an optional PowerShell scheduled task with setup and removal instructions. |
| Ubuntu GNOME | A ZIP that switches images by local time. Pause, resume or restore the previous wallpaper. |
| iPhone, iPad, Android | Time-labeled images. Scheduling depends on the device and its automation features. |

The [demo page in Chinese](https://daylight-wallpaper.xhengxxxx.chatgpt.site/) includes four coastal railway images and setup and restoration instructions. Downloading the skill leaves your desktop unchanged. Review the scripts before enabling them on your device.

**English documentation**　[Workflow](./docs/en/SKILL.md) · [Design guide](./docs/en/design.md) · [Export guide](./skill/references/export.md) · [Source files](./skill/)

---

**24h-dynamic-wallpaper.zip** · SHA-256  
`6c1d79ff44819b73ce09b1c391233e507c3397b8a814b3ace936abf078c6286f`

刘衡 · Liu Heng · [许可 / License · MITNC-1.0](./LICENSE)
