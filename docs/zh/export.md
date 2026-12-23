# 动态壁纸导出手册

[项目首页](../../README.md) · [English](../../skill/references/export.md) · [操作流程](../../skill/SKILL.md) · [设计向导](../../skill/references/design.md)

在制图端运行工具。接收者只需要对应设备的成品和安装说明。将素材和 JSON 项目放在技能目录之外。打包测试时不要运行会修改用户设置的辅助程序。

## 项目配置

制图端使用 POSIX 系统、Node.js 18 或更高版本、提供 `magick` 命令的 ImageMagick 7，以及 DejaVu Sans 字体。也可以用 `font` 指定已安装的字体。压缩包需要 `zip` 和 `unzip`。定时 HEIC 需要 Python 3.9 或更高版本，以及支持 libx265 的 FFmpeg。视频需要支持 libx264 的 FFmpeg 和 ffprobe。制作 6K 壁纸前检查磁盘可用空间。

使用可信的本地 sRGB 位图。广色域素材先根据实际色彩配置文件转为 sRGB。输入路径相对于 JSON 文件。每次运行都要指定新的输出路径。

```json
{
  "frames": {
    "00:00": "night.jpg",
    "06:00": "sunrise.png",
    "12:00": "noon.jpg",
    "18:00": "sunset.png",
    "20:00": "twilight.jpg"
  },
  "count": 96,
  "size": [6144, 3456],
  "screens": [[3840, 2160], [2560, 1600]],
  "focus": [0.5, 0.5],
  "cover": "12:00",
  "mode": "blend",
  "targets": ["mac", "windows", "gnome", "video"],
  "out": "landscape-v1"
}
```

## 先看一张，无需排期

只放入用户指定时刻的一张图。预览接受任意 HH:MM，无需先设张数。只有一个时刻时，渲染器自动将它选为封面。若有多张输入，用 `cover` 固定预览时刻。除非用户想比较多块屏幕，否则只展示 `sample.jpg`。保留 `screens.jpg` 供检查裁切。每次导出都用新的 `out`。

```json
{"frames":{"18:15":"master.png"},"size":[3440,1440],"out":"proof"}
```

```sh
node "$SKILL_DIR/scripts/wallpaper.mjs" proof.json --preview
```

## 确认后批量制作

逐张设计时可以从下面的简短设置文件开始。只有每小时轮完四季时才加 `seasonOrder`。这个例子把秋景固定在 18:15。若样图时刻不在所选时间表内，或还要修改构图裁切或时钟，就省略 `approved`。

```json
{
  "size":[3440,1440],"count":96,"targets":["gnome"],"out":"release",
  "cover":"18:15","seasonOrder":["summer","autumn","winter","spring"],
  "frames":{"18:15":"master.png"},
  "approved":{"time":"18:15","file":"proof/sample.jpg"}
}
```

```sh
node "$SKILL_DIR/scripts/wallpaper.mjs" settings.json --plan > plan.json
node -e "require('fs').writeFileSync('project.json',JSON.stringify(require('./plan.json').recipe,null,2),{flag:'wx'})"
# Create the missing artwork, then check remaining times.
node "$SKILL_DIR/scripts/wallpaper.mjs" project.json --plan > progress.json
# Generate clock layers first if the project has a clock.
node "$SKILL_DIR/scripts/wallpaper.mjs" project.json
```

### 生成计划与复用样图

- 将这些 JSON 文件放在同一目录。计划脚本会把缺少部分或全部时刻的 `frames` 补成完整的 `exact` 配置。必要时替换建议的 `sources/HHMM.png` 路径。脚本会列出已有文件、缺少的时刻和季节标签。把逐张创作说明与审查记录另存，避免重新扫描时覆盖。文件数齐全只代表文件存在。
- `independent:true` 要求使用精确匹配模式。脚本会在叠加图层**之前**拒绝重复的源文件，也会拒绝重复的最终 JPEG。计划脚本默认启用。只有明确要复用同一素材时才设为 `false`。仍需另外检查实际画面。也可以跳过生成计划，直接把本手册开头的项目文件交给渲染器。
- `approved` 原样复制一张已核验的最终 sRGB JPEG，保留画面上可见的时钟。尺寸、时刻及全部显示选项必须吻合。`frames` 中仍要提供干净的原始素材。这个字段只适用于预览生成且已移除元数据的文件。禁止把这张带标记的样图当成其他时刻的干净底图。

### 输出平台与时间安排

- 只导出用户需要的平台。`mac` 生成 `24h.heic`。`windows` 和 `gnome` 分别生成包含图片和对应平台辅助程序的 ZIP。`mobile` 和 `images` 生成不含可执行代码的图包。`video` 生成 12 秒、每秒 24 帧的无声 H.264 预览，尺寸限制在 1920 × 1080 或 1080 × 1920 以内。每张静帧按它在时间轴上的占比停留。这是延时预览，无法驱动场景动画或系统时钟。
- 手机单独准备竖版母图。把 `size` 设为实际像素，例如 `[1080,2340]`，把 `targets` 设为 `["mobile"]`。提供四个手动选项时，设置 4 张，使用午夜、清晨、正午和黄昏四张关键图。默认时间表从 00:00 开始。若时刻间距不均，选出核准的原图，以各自的 HHMM 命名并附手动时间表。平板的横竖两种方向都要保留主体构图。
- 输入键为本地 24 小时制 HH:MM。输出 2–96 张，间隔为相等的整分钟数，且须整除 1440。完整渲染每轮至少需要两个关键时刻。`blend` 在 sRGB 空间按时间加权混合，跨午夜循环衔接。`exact` 要求每个输出时刻都有相应图片。`hold` 保持上一张直至下一个关键时刻。需要精确控制时，提前画好各帧并使用 `exact`。`cover` 从排定时刻中选择封面，张数为偶数时默认正午。
- 每小时轮完四季，共 96 张，使用一份精确匹配的 `frames` 和按 :00、:15、:30、:45 排列的 `seasonOrder`。数组中 `spring`、`summer`、`autumn`、`winter` 各出现一次。也可以用 `seasons` 替换 `frames`，按这四个位置分别放入独立的时间映射表。只有后一种格式省略 `seasonOrder` 时才默认从春季开始，接着是夏、秋、冬。季节映射表之间禁止混合。若每六小时换一季，省略两个季节字段，直接使用精确匹配表。季节标签本身不会改变画面。

### 图层和屏幕适配

- 可选字段 `overlays` 指向等大透明 PNG 文件夹，文件名如 `0000.png`、`0015.png`。每个排定时刻都要有对应文件。渲染器先混合与裁切，再叠加这些图层。需要时在图层上画好所有时钟、反光和阴影。
- `size` 为一对偶数像素值。`focus` 用 0 到 1 之间的比例指定源图裁切中心，超出边界时会自动限制。只有居中铺满会切掉主体时才调整。`screens` 最多列 12 组设备尺寸。渲染器对最终位图分别模拟居中铺满。`manifest.json` 中的 `centerFillSafeRect` 按左、上、右、下四个比例记录共同安全区。清单同时记录源尺寸与放大比例，大于 1 代表进行了上采样。手机除几何检查外，还需要目视核对时间和小组件区域。

## 可选时钟图层

用户选择实际表盘或数字显示时才使用。靠日照、作息、物件、抽象周期和天象体现时间的画面无需时钟图层。把钟融入墙面或车站时，先准备不带指针和数字的底图，再将钟面叠到正对镜头的对应圆盘上。如有透视、投影或日晷，另行绘制定制图层。

要自动核验 24 小时制七段数码钟，使用正对镜头的显示面板，按下面的示例配置。`center` 可用画布归一化坐标或像素坐标。宽高以像素为单位，最小为 128 × 28，优先使用 352 × 72 或 176 × 36。`offsets` 可按时刻指定整数像素偏移。面板是否对齐要单独检查。

```json
{"overlays":"clock-full","clock":{"style":"segmented","center":[0.5,0.24],"width":352,"height":72,"offsets":{"18:15":[2,-1]}}}
```

渲染器自动读取每张最终 JPEG 中的七段显示。发现不一致会在打包前停止。检查 `manifest.json` 的 `readback.verified`。重新检查目录时，在项目目录中运行 `node "$SKILL_DIR/scripts/clock.mjs" project.json --verify release/frames`。检查样图时运行 `node "$SKILL_DIR/scripts/clock.mjs" proof.json --preview --verify proof`。脚本只支持读回七段数码钟。指针钟、文字数字钟和手绘图形都需要逐张目视检查。

使用传统表盘时，在已有 `size`、`cover`、`count`、`frames` 和 `out` 的同一项目中增加下面两项。按构图和屏幕安全区确定位置。示例使用指针钟。需要明确的 24 小时制 HH:MM 时选择 `digital`。12 小时制指针钟的时针会随分钟偏转。两者显示的都是**本帧排定的时刻**，只在换图时更新。

```json
{
  "overlays": "clock-proof",
  "clock": {"style":"analog", "center":[0.73,0.37], "width":0.18, "theme":"light"}
}
```

指针钟和文字数字钟的 `center` 以最终画布左上角为起点，横纵坐标分别按宽高比例填写。`width` 是画布短边的比例，换算后的宽度至少 48 像素，建议达到 120 像素。表盘主题可选 `light` 或 `dark`。每次在新 `out` 路径外另建 `overlays` 文件夹。先创建时钟图层，再合成。不要覆盖已有自定义图层。若还需要其他图层，在独立文件夹中与时钟 PNG 合并，再把渲染器指向该位置。

```sh
node "$SKILL_DIR/scripts/clock.mjs" proof.json --preview
node "$SKILL_DIR/scripts/wallpaper.mjs" proof.json --preview
node "$SKILL_DIR/scripts/clock.mjs" project.json
node "$SKILL_DIR/scripts/wallpaper.mjs" project.json
```

只让固定图片上的钟表变化时，把 00:00 和 12:00 两个键指向同一文件，使用 `hold`。检查夜间和正午的可读性，并核对每块屏幕的边缘。以 96 张为例，平台按排定时间换图时，18:15 的显示会保持到 18:29 结束。

## 检查与交付

预览模式生成 `sample.jpg`、`screens.jpg` 和一份 JSON 报告。完整模式生成 `frames/HHMM.jpg`、`preview.jpg`、`screens.jpg`、`manifest.json` 和请求的导出文件。渲染器检查每张 JPEG 的尺寸、记录重复哈希、核对视频帧数并测试压缩包完整性。还要复查重复项、记录的时间表和视觉连贯性。

缩略图表使用真实输出帧，文字标注在图片之外。四季缩略图表抽取 00、06、12、18 点各自连续四个一刻钟的画面。其他缩略图表最多抽取 12 张。要检查全套，分小批另做缩略图表。导入相册时只选择 `frames/`。

已有同尺寸、宽高均为偶数的 sRGB JPEG 时，可用 `python3 "$SKILL_DIR/scripts/heic.py" frames day.heic --first 1200` 单独封装 HEIC。输入从 0000 开始，使用四位 HHMM 文件名。选取已有时刻作为封面，主图的索引为零。下面的只读测试用于在包含 `manifest.json` 和 `24h.heic` 的输出目录中检查 Apple 时间索引。此外，用支持 HEIC 的读取器解码封面和抽样帧。只有实际接触到目标平台时才能做实机测试。

```sh
python3 - <<'PY'
from pathlib import Path
import base64, json, plistlib, re
m=json.loads(Path('manifest.json').read_text())
data=Path('24h.heic').read_bytes()
encoded=re.search(rb'apple_desktop:h24="([^"]+)"',data)[1]
clock=plistlib.loads(base64.b64decode(encoded))
n=m['count']
assert len(clock['ti'])==n and sorted(row['i'] for row in clock['ti'])==list(range(n))
for j,row in enumerate(clock['ti']):
    assert abs(row['t']-j/n)<1e-9
    if m['schedule'][j]['time']==m['cover']:
        assert row['i']==0
print(n, 'timed images')
PY
```

## 在接收设备上使用

### macOS

将 HEIC 保存在本地。进入“系统设置 → 墙纸”，添加文件或所在文件夹，选中壁纸。如果提供“动态”选项，就选用该模式。保留 HEIC 原件，避免转成单张 JPEG。若只显示静态画面，先检查本地原件和系统版本，再判断兼容性。

### Windows

将 `windows.zip` 解压到固定、可信且只有当前用户能写入的本地文件夹。需要按本地时间切换时，使用“图片”模式。在该目录打开 Windows PowerShell。用户明确选择定时切换后，再运行 `.\Windows-Clock.ps1 -Install`。它会为当前用户注册登录触发和每分钟一次的时钟检查，设置一张桌面图片并记录备份路径。

移动或替换文件夹前，在原目录运行 `.\Windows-Clock.ps1 -Remove`。脚本会尝试恢复上次的本地静态图片，无法恢复 Windows 聚焦、主题、幻灯片或独立多显示器布局。`-Once` 会立即换图且不做备份。遵守系统执行策略。禁用脚本时，可以在“设置 → 个性化 → 背景 → 幻灯片放映”中选择 `frames`。系统按间隔轮换，无法保证与实际时刻对齐。

### Ubuntu / GNOME

完整交付 `gnome.zip`。压缩包包含可执行的 Python 入口、图片和中英文安装步骤。以已登录的普通用户身份在文件所在目录运行 `/usr/bin/python3 -I gnome.zip`，或者解压后运行 `/usr/bin/python3 -I __main__.py`。命令会备份背景设置，为浅色和深色主题启用缩放铺满，安装到 `~/.local/share/24h-dynamic-wallpaper`，并在登录时启动本地时间监视程序。需要 Python 3.9 或更高版本、gsettings 和 GNOME 会话。禁止使用 sudo。

- 安装前若只准备 XML 且不更改桌面，在命令末尾加 `--prepare`。默认命令会替换当前壁纸集。每个用户同时只能启用一套。
- 运行 `/usr/bin/python3 -I ~/.local/share/24h-dynamic-wallpaper/wallpaper.py --pause` 暂停。将最后一个参数替换为 `--resume` 可继续，`--restore` 可恢复原背景，`--uninstall` 可恢复并移除安装文件。测试时只用一次性的 HOME 和隔离的设置，不要触碰用户的实际桌面。
- 出现平铺时检查 GNOME 是否设为缩放铺满（zoom），以及是否有其他壁纸程序干预。黑边仍存在时先检查 JPEG 是否自带边框，再核对宽高比和显示器布局，必要时按目标屏幕重新制作。居中铺满可能裁掉边缘。KDE、Xfce 及其他桌面需要另行验证。

### iPhone 和 iPad

保存需要的图片。若只有几个时刻且系统版本支持，可为每个锁定屏幕配一张壁纸，分别关联不同的专注模式，然后在“设置 → 专注模式”中排定时间。专注模式可能改变通知行为并跨设备同步。若不希望这样，改用手动选择，或在支持的设备上用“照片随机显示”。随机显示无法强制执行 HHMM 顺序。提供特定版本的操作步骤前先核对当前设备文档。

### Android

解压按时间命名的 JPEG。在“壁纸和样式”或图库中选图并设为主屏幕或锁屏。提供定时方案前，先查该机型的模式或例程是否同时支持按时刻触发和设置壁纸。若不支持，提供手动选图方案。只有设备支持或用户需要预览时才提供视频。各款 Android 启动器对视频和定时功能的支持情况不同。

### 设备参考资料

[Mac](https://support.apple.com/guide/mac-help/mchlp3013/mac) · [Windows](https://support.microsoft.com/en-us/windows/experience/personalization/change-the-desktop-background-in-windows) · [iPhone 专注模式](https://support.apple.com/guide/iphone/iph5c3f5b77b/ios) · [Pixel](https://support.google.com/pixelphone/answer/7289143) · [GNOME](https://help.gnome.org/system-admin-guide/backgrounds-extra.html)
