# 小哇魔方天梯榜

跨品牌三阶智能魔方的 Web 原型。可以连接实体魔方，也可以用虚拟魔方练习。成绩与回放保存在当前浏览器。

**[在线试玩小哇魔方天梯榜](https://flyzss.github.io/cube/#practice)**。打开即可用虚拟魔方练习。连接实体魔方需使用支持 Web Bluetooth 的浏览器。

- 作者 · 清河县翼程软件开发工作室张书朔
- 作者网站 · [hbycrj.com](https://hbycrj.com/)
- 项目源码 · [GitHub](https://github.com/flyzss/cube)

## 本地运行

需要 Node.js 24 和 Git。蓝牙库依赖固定到上游提交，由 npm 安装时构建。

```powershell
npm ci
npm run dev
```

在支持 Web Bluetooth 的浏览器中打开终端打印的本地地址。使用手机访问时，通过可信 HTTPS 提供页面。Safari 可使用虚拟魔方，实体连接需要另一种接入方式。

## 体验流程

1. 虚拟魔方可以点击「应用打乱」。也可以点击转动按钮，或用 `U R F D L B` 键跟随公式，按住 `Shift` 可逆转。
2. 实体魔方从右上角连接。等待贴纸状态同步，先把魔方还原，然后按公式打乱。驱动会先尝试获取蓝牙地址，必要时再显示输入框。
3. 打乱完成后，第一步开始计时，还原时自动停表。点击最近成绩或历史记录可回放。
4. 实体连接中断后，点击「重新连接」，在浏览器中选择同一设备。重新同步后再开始下一轮。

「还原求解」读取屏幕上的当前三阶状态，可按公式和动画跟做。正转、逆转和半圈各算一步。可用解先显示，浏览器在后台继续尝试证明最少步数。超过 10 秒时保留已验证可还原的公式。辅助还原独立于速拧成绩。

如果需要手动输入地址，可在 Windows 的独立 Chrome 中打开 `chrome://bluetooth-internals/#devices`，唤醒魔方并按广播名称查看 `Address`。Android 也可用 [nRF Connect](https://github.com/NordicSemiconductor/Android-nRF-Connect) 扫描，找到设备后复制其地址。用同一浏览器再次连接时，驱动会从本地缓存读取已成功验证的地址。

## 构建与验证

```powershell
npm test
npm run build
npm run preview
```

| 样品建议 | 驱动系列 | 实机状态 |
| --- | --- | --- |
| GAN 356 i3 | GAN | 待验证 |
| 魔域 WeiLong V10 AI | MoYu | 待验证 |
| X-Man Tornado V4 AI | QiYi | 待验证 |
| GiiKER 或小米智能魔方 | GiiKER | 待验证 |
| GoCube 或 Rubik’s Connected | GoCube | 待验证 |

每台记录型号、固件、浏览器和系统，检查配对、连续快转、错转撤销、完整还原、还原途中断线和重连后重新同步。当前原型使用设备转动时钟或浏览器时钟记录训练成绩，跨设备公平性仍需实测。

## 项目依赖

- 蓝牙接入使用 [smartcube-web-bluetooth](https://github.com/poliva/smartcube-web-bluetooth/tree/2077416d6c828ec926dee424cf1bbfe4c0f25a47)，许可证为 MIT。
- 随机打乱使用 [cubing.js](https://github.com/cubing/cubing.js#license)。按其 MPL-2.0 许可使用库的发布包。
- 图标使用 [Lucide](https://lucide.dev/license)，字体使用 Fontsource 提供的 Barlow Condensed 和 Space Grotesk。
