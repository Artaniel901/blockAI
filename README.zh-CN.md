# blockAI Lite

[English](README.md) · [Bahasa Indonesia](README.id.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · **简体中文** · [Español](README.es.md)

这是一个 Chrome 扩展程序（Manifest V3），可以拦截广告和跟踪器，限制弹窗，并在你打开危险链接或网站之前发出警告。所有检查都在你自己的电脑上进行，没有遥测。

当前版本：0.16.2。主页面板和检查页面提供 16 种语言。详情页和设置页目前只有印度尼西亚语。

Android 版本：[blockAI for Android](https://github.com/Artaniel901/blockAI-android)。

## 截图

| 主页面板 | 链接检查 |
|---|---|
| <img src="docs/screenshots/popup-home.png" width="300" alt="blockAI 主页面板，有 YouTube、上网浏览和检查文件或链接三个按钮"> | <img src="docs/screenshots/check-link.png" width="480" alt="链接检查页面，显示 evil.example 的结果为危险"> |

| 风险页面前的警告 | 被拦下的页面 |
|---|---|
| <img src="docs/screenshots/link-guard-warning.png" width="420" alt="Link Guard 在一个仿冒银行登录的页面上显示警告"> | <img src="docs/screenshots/blocked-page.png" width="420" alt="因为地址在威胁列表中而被拦下的页面"> |

设置页，防护概览：

<img src="docs/screenshots/settings.png" width="860" alt="设置页面，显示防护概览和最近的事件">

这些截图来自本地测试服务器上的测试用 Chrome 配置文件。截图中的网站名称（evil.example、bca-login-verify.example）是虚构的。

## 功能

### 广告、跟踪器和页面元素
- 用 Chrome 的网络规则（declarativeNetRequest）拦截广告和跟踪器请求。列表由 EasyList、EasyPrivacy、ABPindo（印度尼西亚）、List-KR 和 YousList（韩国）生成。
- 隐藏广告元素，为 2,619 个网站提供专门的规则。如果你开启，也可以隐藏 Cookie 提示横幅。
- 元素选择器：点击页面上想隐藏的部分，规则就会保存到该网站。
- 在普通网站上处理广告拦截检测脚本，并在短链接页面上提供帮助，但不会加快它们的倒计时。

### 弹窗
- 两种模式：平衡和严格。平衡模式仍然允许你自己点击打开的窗口。严格模式会限制所有新窗口，包括登录窗口。

### 危险链接和网站
- Link Guard 会检查可疑的地址模式：仿冒印度尼西亚和韩国品牌（BCA、BRI、DANA、Tokopedia、Naver、Toss 等）的域名、看起来像拉丁字母的西里尔字母或希腊字母，以及来自免费上传主机的程序文件。
- 本地 ML 模型（在 PhiUSIIL 数据集上训练的逻辑回归）会给域名打分。它会从你自己的选择中学习，例如“Situs ini aman”（这个网站安全）或“Laporkan phishing”（举报钓鱼）。
- 公开的钓鱼和恶意软件域名列表每 12 小时自动更新一次。在这些列表上的页面会在打开之前被拦下。

### 主页和检查
- 主页面板有三个大按钮：YouTube、上网浏览、检查文件或链接。
- 检查文件或链接：粘贴一个链接，结果会显示为安全、需要再看一看或危险，并附上原因。链接不会被打开，也不会被发送到任何地方。
- 每个下载都会按文件名、文件类型、Chrome 自己的判断和来源网站进行检查。blockAI 从不打开或运行下载的文件。

### 按网站设置
- 网站配置：广告、跟踪器、元素、弹窗、Cookie 横幅、Link Guard 和 ML 可以对每个网站及其子域名分别设置。
- 可以暂停某一个网站，也可以暂停所有网站。
- 银行、电子钱包、支付网关和政府网站永远不会被广告列表过滤，所以它们可以正常使用。

### 你的数据
- 本地的每日和 7 天历史记录：被隐藏的元素、被阻止的弹窗、警告和被拦下的页面。只记录域名。历史记录保留 30 天，可以关闭记录，也可以删除历史记录。
- 在设置的 Data & cadangan（数据和备份）里可以完整备份和恢复。恢复可以撤销。

### blockAI Companion（可选）
如果安装了 blockAI Companion Windows 应用，主页面板会显示电脑的安全评分和它的程序检查结果。下载完成的文件也可以由 Companion 检查。两者通过 Native Messaging 通信，只在那台电脑上进行。Companion 不在这个仓库里，没有它扩展程序也能完整使用。

## YouTube

YouTube 会检查自己的广告。当它的广告或广告统计被拦截、从视频数据中剥离、被隐藏或被自动跳过时，免费的 YouTube 账号可能会收到不允许使用广告拦截器的警告，视频也可能卡住。

所以 blockAI 默认不在 YouTube 上过滤广告和跟踪器（youtube.com、youtube-nocookie.com、youtubekids.com、嵌入其他网站的 YouTube 视频，以及 YouTube 内的框架）。全局设置和自动模式都不会改变这一点。链接检查、危险网站拦截、弹窗控制、Cookie 横幅和你自己的元素规则在 YouTube 上仍然有效。

想拦截 YouTube 广告：打开 youtube.com，点击 blockAI 图标，打开 Atur situs ini（设置这个网站），打开 Iklan（广告），如果需要也打开 Tracker，按 Simpan（保存），然后重新加载页面。之后 YouTube 可能会显示它的广告拦截器警告。blockAI 从不隐藏这个警告，让你始终看到真实情况。想恢复默认，请把两个开关再关掉并保存。

## 隐私

- 没有遥测，也不需要账号。设置、历史记录和 ML 学习数据都保存在你电脑上的 Chrome 存储中。
- 扩展程序只从 `malware-filter.gitlab.io` 下载两个威胁列表，每 12 小时一次。你的浏览历史不会被发送。你可以在设置里用“Daftar ancaman otomatis”（自动威胁列表）关闭这个下载。
- 扩展程序不会读取或修改 HTTPS 连接，也不会安装证书。

## 安装

blockAI Lite 还没有上架 Chrome 应用商店。安装方法：

1. 下载这个仓库（Code 按钮，然后选 Download ZIP）并解压。请把文件夹放在不会被删除的地方。
2. 在 Chrome 中打开 `chrome://extensions`。
3. 打开右上角的开发者模式。
4. 点击“加载已解压的扩展程序”，然后选择包含 `manifest.json` 的文件夹。
5. 从工具栏的拼图图标中固定 blockAI 图标。

Chrome 直接从这个文件夹运行扩展程序，所以不要移动或重命名它。扩展程序 ID 由文件夹路径计算得出：换一个文件夹就是一个新的扩展程序，你原来的设置和 ML 学习数据不会跟着过去。

要更新，请用新版本替换文件夹里的内容，然后在 `chrome://extensions` 中点击 blockAI Lite 的“重新加载”。每个版本的变更都列在 [INSTALL.md](INSTALL.md) 里（印度尼西亚语）。

最低 Chrome 版本是 121。其他基于 Chromium 的浏览器尚未测试。

## 权限

| 权限 | 用途 |
|---|---|
| `storage` | 设置、网站配置、本地历史记录和 ML 学习数据 |
| `alarms` | 每 12 小时更新一次威胁列表 |
| `declarativeNetRequest` | 拦截广告、跟踪器和危险网站的请求 |
| `activeTab`, `tabs` | 知道当前标签页打开的是哪个网站，用于面板和网站配置 |
| `nativeMessaging` | 与 blockAI Companion 通信（如果已安装） |
| `downloads` | 读取下载列表，以检查有风险的文件 |
| `scripting` | 只在你开启了广告拦截的 YouTube 域名上添加 YouTube 脚本 |
| `http://*/*`, `https://*/*` | 在每个网站上运行过滤器和 Link Guard |

## 文件夹结构

| 路径 | 内容 |
|---|---|
| `manifest.json` | 扩展程序声明和版本号 |
| `background.js` | Service worker：设置、网络规则、威胁列表、下载 |
| `core.js` | 共享的策略逻辑：网站配置、YouTube 规则、动态规则 |
| `content.js`, `anti-adblock.js`, `popup-guard.js`, `site-ads.js`, `player-ads.js` | 在页面中运行的脚本 |
| `youtube-network.js` | 移除 YouTube 广告数据；只在你开启时才会加入 |
| `phishing-ml.js`, `phishing-ml-page.js` | 本地 ML 模型 |
| `pages/` | 面板、设置、拦截页和检查页 |
| `rules/`, `data/` | 转换后的过滤列表、种子数据、翻译 |
| `ml/` | 数据集和模型训练脚本 |
| `docs/screenshots/` | 这份 README 中的图片 |
| `tools/` | 构建和检查工具 |
| `tests/` | 自动化测试 |

## 开发

没有 npm 依赖。只需要 Node.js 22 或更高版本（已用 Node.js 24 测试）。

在仓库文件夹中运行所有测试：

```bash
node --test "tests/*.test.js"
```

重新构建过滤列表。这会把最新的列表下载到你选择的缓存文件夹：

```bash
node tools/build-filters.cjs <cache-folder> --download
```

其他工具：
- `node tools/contrast.cjs` 检查界面文字颜色的对比度。
- `node tools/ui-shots.cjs <extension-folder> <output-folder>` 在无头测试用 Chrome 中渲染扩展程序页面并保存截图。所有主机名都解析到本地测试服务器。
- `tools/build-i18n.cjs` 根据 `tools/i18n-own.cjs` 和 blockAI Android 应用的文本生成 `data/i18n.js`。它需要那个 Android 项目的 `res` 文件夹。
- `ml/` 里是数据集构建器和模型训练。见 [ml/README.md](ml/README.md)。

## 局限

- 内置的广告列表只有在重新构建扩展程序时才会改变。威胁列表会自动更新，广告列表不会。
- 扩展程序只能在 Chrome 中使用。其他应用内的广告它管不到。
- “安全”表示检查没有发现问题，并不保证网站或文件一定安全。
- 自动化测试使用测试页面和模拟 API。已登录的免费账号在 YouTube 上的表现尚未做过实测。

## 许可证

blockAI 代码采用 MIT 许可证，见 [LICENSE](LICENSE)。

内置的过滤数据（`rules/ads.json`、`rules/trackers.json`、`data/filters.js`）转换自第三方列表，并保留它们原有的许可证：EasyList、EasyPrivacy 和 ABPindo（GPL-3.0 或 CC BY-SA 3.0）、List-KR（GPL-3.0）和 YousList（CC BY 4.0）。ML 模型在 PhiUSIIL 数据集上训练（Prasad 和 Chandra，2024，CC BY 4.0）。详情见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。
