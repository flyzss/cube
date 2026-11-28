---
name: 小哇魔方天梯榜
description: 以成绩单为线索的三阶魔方练习工具。
colors:
  primary: "#def67e"
  primary-hover: "#edffab"
  lime-ink: "#222909"
  violet: "#c5afff"
  violet-hover: "#dacbff"
  violet-faint: "#29223a"
  ink: "#181124"
  surface: "#111015"
  panel: "#1a1920"
  panel-deep: "#15141a"
  panel-raised: "#23212c"
  rule: "#34313e"
  text: "#f4f0fa"
  muted: "#b2adbf"
  amber: "#ffd397"
  danger: "#ffb7ba"
typography:
  display:
    fontFamily: "Barlow Condensed, Space Grotesk Variable, sans-serif"
    fontSize: "clamp(55px, 6.7vw, 96px)"
    fontWeight: 700
    lineHeight: 0.99
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Space Grotesk Variable, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: "clamp(30px, 4vw, 43px)"
    fontWeight: 750
    lineHeight: 1.22
    letterSpacing: "-0.035em"
  title:
    fontSize: "15px"
    fontWeight: 750
  body:
    fontFamily: "Space Grotesk Variable, Microsoft YaHei UI, PingFang SC, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontSize: "12px"
rounded:
  tag: "5px"
  key: "6px"
  control: "8px"
  panel: "13px"
spacing:
  control-gap: "8px"
  panel-padding: "16px"
  grid-gap: "18px"
  page-gap: "24px"
components:
  button-training:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.lime-ink}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  button-training-hover:
    backgroundColor: "{colors.primary-hover}"
  button-device:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  button-device-hover:
    backgroundColor: "{colors.violet-hover}"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  nav-selected:
    backgroundColor: "{colors.violet-faint}"
    textColor: "{colors.violet}"
    rounded: "{rounded.control}"
    padding: "0 13px"
  text-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "8px 11px"
  stage-chip:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.tag}"
    padding: "3px 8px"
  timing-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel-padding}"
---

# 小哇魔方天梯榜设计系统

## Overview

**Creative North Star: "速拧成绩单"**

石墨底色和细分隔线勾勒出成绩单的结构。三维魔方呈现当前状态，计时读数用高对比的大号数字承接一轮还原的节奏。

关键特征

- 低眩光石墨界面配浅紫连接控件和导航选中态。
- 酸绿色标出当前训练动作和训练进度。
- 魔方和计时占据主要视觉位置，成绩信息沿细线对齐。

## Colors

### Primary

酸绿用于应用打乱、打乱公式的当前步和计时阶段。已连接指示点沿用酸绿，配合设备名称确认状态。

### Secondary

浅紫用于蓝牙连接按钮、导航选中态、图标、链接和键盘焦点。

### Tertiary

等待或状态失同步用琥珀色，错误反馈用浅红色。

### Neutral

石墨色由页面、侧栏、面板和悬停表面形成层级。正文采用高亮浅色，辅助标签保持温和的对比，边框和数据分隔线使用同一种细线色。

## Typography

正文和标题用 Space Grotesk Variable，中文回退到 Microsoft YaHei UI 和 PingFang SC。Barlow Condensed 用于计时和成绩读数，等宽数字保持计时跳动时的位置稳定。正文为 15 px，短标签为 12 px。

## Layout

工作区最大宽度为 1210 px。桌面采用 206 px 侧栏，练习区按 `minmax(0, 1.75fr) minmax(290px, 1fr)` 划分舞台与数据栏，列间距为 18 px。

宽度至 1120 px 时缩窄侧栏并把虚拟操作键排为三组一行。至 900 px 时导航移到页眉下方。至 650 px 时练习区改为单列，计时置顶，等待打乱时公式紧随计时。进入就绪、计时或回放后，舞台与操作控件排在公式前，计时过程中计时面板吸附于屏幕上方。

## Elevation & Depth

常规面板通过背景色差与 1 px 边框分层。舞台以 27 px 方格和低亮度径向渐变承托立方体，贴片借助细微内阴影和面间亮度差维持立体感。立方体下方使用模糊投影。

## Shapes

面板采用 13 px 圆角，按钮、导航和输入框采用 8 px 圆角，小型标签采用 5 px 圆角。舞台在圆角边界内裁切背景和立体场景，魔方的每个面保留清晰的三乘三分格。

## Components

- **按钮** 控件最小高度为 44 px。应用打乱使用酸绿，连接设备使用浅紫，新打乱等次级动作使用描边按钮。键盘焦点用外移 4 px 的 2 px 紫色描边。
- **导航与状态** 图标配文字，当前页使用紫字和淡紫底。打乱公式以可换行的单步标签显示，当前步突出，已完成的步恢复为较淡的样式。
- **计时与成绩** 居中排布大号计时，转动次数与平均转速在底部并列。成绩行用细线分隔，成绩数字与计时采用同一数字字体。
- **三维舞台** 默认视角呈现三个面，支持拖动观察和一键重置视角。移动端舞台保留纵向页面滚动。

## Do's and Don'ts

- **Do** 让计时数字和立方体保持首要视觉位置。
- **Do** 保留设备、阶段和当前步的文字信息。
- **Don't** 将魔方贴片色用作界面状态色。
