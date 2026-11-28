import box from 'lucide-static/icons/box.svg?raw';
import bluetooth from 'lucide-static/icons/bluetooth.svg?raw';
import timer from 'lucide-static/icons/timer.svg?raw';
import history from 'lucide-static/icons/history.svg?raw';
import refresh from 'lucide-static/icons/refresh-cw.svg?raw';
import shuffle from 'lucide-static/icons/shuffle.svg?raw';
import rotate from 'lucide-static/icons/rotate-ccw.svg?raw';
import rotateClockwise from 'lucide-static/icons/rotate-cw.svg?raw';
import keyboard from 'lucide-static/icons/keyboard.svg?raw';
import left from 'lucide-static/icons/chevron-left.svg?raw';
import right from 'lucide-static/icons/chevron-right.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import info from 'lucide-static/icons/info.svg?raw';
import arrow from 'lucide-static/icons/arrow-right.svg?raw';
import { faces } from './cube.ts';

export const icons = { box, bluetooth, timer, history, refresh, shuffle, rotate, rotateClockwise, keyboard, left, right, play, pause, info, arrow };

/** 图标的文字由对应的按钮或链接提供，辅助技术不需要朗读图形。 */
export function icon(name: keyof typeof icons): string {
  return icons[name].replace('<svg', '<svg aria-hidden="true" focusable="false"');
}

/** 页面骨架采用原生控件，动态设备名和历史数据由调用方设置文本。 */
export function mountView(root: HTMLElement): void {
  root.innerHTML = `
    <header class="app-header">
      <a class="wordmark" href="#practice" aria-label="小哇魔方天梯榜首页">
        <span class="brand-icon">${icon('box')}</span><span>小哇魔方天梯榜</span>
      </a>
      <div class="header-actions">
        <span class="header-status"><span class="status-dot" id="connection-dot"></span><span id="header-device">虚拟模式</span></span>
        <button id="connect" class="button button-primary">${icon('bluetooth')}<span id="connect-label">连接魔方</span></button>
      </div>
    </header>
    <div class="app-layout">
      <aside class="sidebar">
        <nav aria-label="主导航" class="nav">
          <a href="#practice" data-view="practice">${icon('timer')}<span>速拧练习</span></a>
          <a href="#history" data-view="history">${icon('history')}<span>历史记录</span></a>
          <a href="#devices" data-view="devices">${icon('bluetooth')}<span>设备兼容</span></a>
        </nav>
        <div class="sidebar-note"><span class="sidebar-mark">3×3</span><span>三阶魔方</span></div>
      </aside>
      <main id="workspace">
        <section id="view-practice" class="view" aria-labelledby="practice-title">
          <div class="page-head">
            <div><h1 id="practice-title">速拧练习</h1><p id="practice-intro">打乱后首转计时，还原即停表。</p></div>
            <div class="practice-actions">
              <button id="new-scramble" class="button button-outline">${icon('shuffle')}<span>新打乱</span></button>
              <button id="start-solver" class="button button-outline" title="对当前魔方求解"><span id="start-solver-label">还原求解</span></button>
            </div>
          </div>
          <div id="feedback" class="feedback" role="status" hidden></div>
          <div class="practice-grid">
            <div class="practice-main">
              <section class="panel arena" aria-label="三维魔方">
                <div class="arena-header"><span><span class="status-dot" id="stage-dot"></span><span id="arena-status">虚拟魔方</span></span><button id="reset-view" class="icon-button" aria-label="重置视角" title="重置视角">${icon('rotate')}</button></div>
                <div id="scene" class="scene" aria-label="可拖动视角的三维魔方">
                  <div class="cube-shadow" aria-hidden="true"></div>
                  <div class="cube" id="cube" aria-hidden="true"></div>
                </div>
                <div class="arena-footer" id="cube-hint">拖动旋转视角</div>
              </section>
              <section id="keyboard-panel" class="panel keyboard-panel" aria-label="虚拟魔方操作">
                <div class="panel-title">${icon('keyboard')}<h2>虚拟转动</h2><span class="keyboard-hint">Shift + 字母逆转</span></div>
                <div class="move-keys">
                  ${faces.map((face) => `<div class="move-key-group"><button class="key" data-move="${face}">${face}</button><button class="key" data-move="${face}'">${face}′</button></div>`).join('')}
                </div>
              </section>
              <section id="replay-panel" class="panel replay-panel" aria-label="还原回放" hidden>
                <div class="panel-title">${icon('history')}<h2>还原回放</h2><button id="close-replay" class="text-button">退出回放</button></div>
                <div class="replay-controls">
                  <button id="replay-prev" class="icon-button" aria-label="上一步">${icon('left')}</button>
                  <button id="replay-play" class="icon-button" aria-label="播放回放">${icon('play')}</button>
                  <button id="replay-next" class="icon-button" aria-label="下一步">${icon('right')}</button>
                  <input id="replay-seek" type="range" min="0" value="0" aria-label="回放步数" />
                  <output id="replay-step"></output>
                </div>
              </section>
            </div>
            <div class="practice-rail">
              <section class="panel timing-panel" aria-labelledby="timing-heading">
                <div class="panel-title">${icon('timer')}<h2 id="timing-heading">还原计时</h2><span id="stage-pill" class="stage-pill">等待打乱</span></div>
                <div class="time-face" id="time-display" aria-label="当前时间">00.00</div>
                <div class="time-stats"><div><span>转动</span><strong id="turn-count">0</strong></div><div><span>平均转速</span><strong id="tps">—</strong></div></div>
                <button id="cancel-solve" class="text-button" hidden>取消本轮</button>
              </section>
              <section class="panel scramble-panel" aria-labelledby="scramble-heading">
                <div class="panel-title">${icon('shuffle')}<h2 id="scramble-heading">本轮打乱</h2><span id="scramble-count"></span></div>
                <div id="solver-panel" class="solver-panel" hidden>
                  <p id="solver-status" class="solver-status" role="status"></p>
                  <p id="solver-detail" class="solver-detail"></p>
                  <div class="solver-controls">
                    <button id="stop-solver" class="text-button">停止搜索</button>
                    <button id="close-solver" class="text-button">退出求解</button>
                  </div>
                  <details id="solver-reference" hidden><summary>查看起始局面的最短公式</summary><p id="solver-reference-formula"></p></details>
                </div>
                <div id="scramble-moves" class="scramble-moves" aria-label="打乱公式"></div>
                <div id="scramble-guide" class="scramble-guide" aria-label="转动动画引导" hidden>
                  <div class="guide-instruction" role="status">
                    <span id="guide-step" class="guide-step"></span>
                    <div class="guide-action"><span id="guide-symbol" class="guide-symbol"></span><strong id="guide-face"></strong></div>
                    <p class="guide-direction"><span id="guide-turn-icon"></span><span id="guide-direction"></span></p>
                    <p id="guide-center" class="guide-center"></p>
                    <p id="guide-motion-hint" class="guide-motion-hint"></p>
                  </div>
                  <div id="guide-scene" class="guide-scene" aria-hidden="true"><div id="guide-cube" class="cube guide-cube"></div></div>
                  <p class="guide-grip">保持白色朝上、绿色朝前。正对要转的面判断顺逆。</p>
                  <div class="guide-controls">
                    <button id="guide-repeat" class="button button-outline">${icon('rotate')}<span id="guide-repeat-label">重播示范</span></button>
                    <button id="guide-follow" class="button button-outline">跟着转</button>
                  </div>
                </div>
                <p id="guide-note" class="guide-note"></p>
                <button id="apply-scramble" class="button button-accent">应用打乱${icon('arrow')}</button>
                <button id="resync" class="button button-outline" hidden>${icon('refresh')}读取魔方状态</button>
              </section>
              <section class="panel recent-panel" aria-labelledby="recent-heading">
                <div class="panel-title">${icon('history')}<h2 id="recent-heading">最近成绩</h2><a class="text-button" href="#history">全部${icon('right')}</a></div>
                <div id="recent-results" class="result-list"></div>
              </section>
            </div>
          </div>
        </section>
        <section id="view-history" class="view" aria-labelledby="history-title" hidden>
          <div class="page-head"><div><h1 id="history-title">历史记录</h1><p>选择一次还原，查看当时的转动顺序和用时。</p></div><a class="button button-outline" href="#practice">返回练习${icon('arrow')}</a></div>
          <section class="panel history-panel" aria-label="还原成绩"><div id="all-results" class="result-list"></div></section>
        </section>
        <section id="view-devices" class="view" aria-labelledby="device-title" hidden>
          <div class="page-head"><div><h1 id="device-title">设备兼容</h1><p>连接实体魔方，或用虚拟魔方体验完整练习流程。</p></div></div>
          <section class="panel device-panel" aria-labelledby="current-device-heading">
            <div class="panel-title">${icon('bluetooth')}<h2 id="current-device-heading">当前设备</h2></div>
            <p id="device-description"></p>
            <div class="device-actions"><button id="device-connect" class="button button-primary">${icon('bluetooth')}连接蓝牙魔方</button><button id="virtual" class="button button-outline">${icon('keyboard')}使用虚拟魔方</button></div>
          </section>
          <section class="panel device-panel" aria-labelledby="compatibility-heading">
            <div class="panel-title">${icon('info')}<h2 id="compatibility-heading">可尝试连接的三阶系列</h2></div>
            <p>系列来自上游驱动，具体型号、固件和平台待实物验证。</p>
            <dl class="compatibility-list">
              <div><dt>GAN</dt><dd>Gen1、Gen2、Gen3、Gen4</dd></div>
              <div><dt>魔域 MoYu</dt><dd>部分 AI、MHC、WRM 系列</dd></div>
              <div><dt>奇艺 QiYi</dt><dd>奇艺智能三阶、X-Man Tornado V4 AI</dd></div>
              <div><dt>计客 / 小米</dt><dd>GiiKER、Mi Smart、Hi- 系列</dd></div>
              <div><dt>Particula</dt><dd>GoCube、Rubik’s Connected</dd></div>
            </dl>
            <a class="text-button" href="https://github.com/poliva/smartcube-web-bluetooth#supported-smart-cubes" target="_blank" rel="noopener noreferrer">查看上游清单${icon('arrow')}</a>
          </section>
        </section>
        <!-- 页脚由各视图共用，切换页面时仍可找到作者、官网和项目源码。 -->
        <footer class="app-footer" role="contentinfo" aria-label="项目署名">
          <p>作者 · 清河县翼程软件开发工作室张书朔</p>
          <div class="app-footer-links">
            <a href="https://hbycrj.com/" target="_blank" rel="noopener noreferrer">hbycrj.com</a>
            <a href="https://github.com/flyzss/cube" target="_blank" rel="noopener noreferrer">项目源码</a>
          </div>
        </footer>
      </main>
    </div>
    <dialog id="mac-dialog" aria-labelledby="mac-title">
      <form id="mac-form">
        <h2 id="mac-title">输入魔方的蓝牙地址</h2>
        <p id="mac-message"></p>
        <label for="mac-address">蓝牙 MAC 地址</label>
        <input id="mac-address" placeholder="例如 AA:BB:CC:DD:EE:FF" required pattern="(?:[A-Fa-f0-9]{2}:){5}[A-Fa-f0-9]{2}" maxlength="17" spellcheck="false" />
        <p>Windows 可在独立 Chrome 的地址栏输入 <code>chrome://bluetooth-internals/#devices</code>，扫描后按设备名查找。</p>
        <div class="dialog-actions"><button class="button button-outline" id="mac-cancel" type="button">取消</button><button class="button button-primary" type="submit">继续连接</button></div>
      </form>
    </dialog>`;
}

/** 集中检查控件是否存在，页面结构的错误会在初始化时暴露。 */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`找不到页面控件 ${id}`);
  return element as T;
}

