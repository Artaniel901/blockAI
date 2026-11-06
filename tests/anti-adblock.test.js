'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createHarness(hostname = 'safelink.example') {
  const listeners = {};
  const intervals = [];
  const timeouts = [];
  let now = 1000000;

  class FakeElement {
    constructor(tagName = 'DIV', className = '', id = '') {
      this.nodeType = 1;
      this.tagName = tagName;
      this.className = className;
      this.id = id;
      this.textContent = '';
      this._offsetHeight = 0;
      this._offsetWidth = 0;
      this._offsetParent = null;
    }
    querySelector() { return null; }
    getBoundingClientRect() {
      return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
    }
  }
  Object.defineProperty(FakeElement.prototype, 'offsetHeight', {
    configurable: true,
    get() { return this._offsetHeight; }
  });
  Object.defineProperty(FakeElement.prototype, 'clientHeight', {
    configurable: true,
    get() { return this._offsetHeight; }
  });
  Object.defineProperty(FakeElement.prototype, 'offsetWidth', {
    configurable: true,
    get() { return this._offsetWidth; }
  });
  Object.defineProperty(FakeElement.prototype, 'clientWidth', {
    configurable: true,
    get() { return this._offsetWidth; }
  });
  Object.defineProperty(FakeElement.prototype, 'offsetParent', {
    configurable: true,
    get() { return this._offsetParent; }
  });

  const document = {
    body: { nodeType: 1 },
    documentElement: { nodeType: 1 },
    addEventListener(type, fn) { listeners[type] = fn; },
    querySelector(sel) {
      if (sel.includes('#btn-main')) return { id: 'btn-main' };
      return null;
    }
  };

  const FakeDate = {
    now() { return now; }
  };
  const fakePerformance = {
    now() { return now; }
  };

  class FakeResponse {
    constructor(body, init = {}) {
      this._body = body;
      this.status = init.status || 200;
      this.ok = this.status >= 200 && this.status < 300;
    }
    async text() { return this._body; }
  }

  const sandbox = {
    location: { hostname, href: 'https://' + hostname + '/?url=aHR0cHM6Ly9tZWRpYWZpcmUuY29tL2ZpbGUvabc' },
    document,
    Element: FakeElement,
    HTMLElement: FakeElement,
    Date: FakeDate,
    performance: fakePerformance,
    Response: FakeResponse,
    fetch: async (url) => {
      throw new TypeError('Failed to fetch: ' + url);
    },
    getComputedStyle: () => ({
      display: 'none',
      visibility: 'hidden',
      opacity: '0',
      width: '0px',
      height: '0px',
      getPropertyValue(prop) { return prop === 'display' ? 'none' : ''; }
    }),
    setInterval(fn, delay) {
      intervals.push({ fn, delay });
      return intervals.length;
    },
    setTimeout(fn, delay) {
      timeouts.push({ fn, delay });
      return timeouts.length;
    },
    URL,
    Reflect,
    Proxy,
    Object,
    Array,
    String,
    Number,
    Math
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;

  const code = fs.readFileSync(path.join(__dirname, '../anti-adblock.js'), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: 'anti-adblock.js' });
  return { sandbox, FakeElement, intervals, timeouts, listeners };
}

test('anti-adblock spoofs global variables, BlockAdBlock, and blocked ad-probe fetches', async () => {
  const { sandbox } = createHarness();
  assert.equal(sandbox.canRunAds, true);
  assert.equal(sandbox.isAdBlockActive, false);
  assert.equal(sandbox.adsbygoogle.loaded, true);

  let notDetectedCalled = false;
  sandbox.blockAdBlock.onNotDetected(() => { notDetectedCalled = true; });
  assert.equal(notDetectedCalled, true);
  assert.equal(sandbox.blockAdBlock.check(), false);

  const res = await sandbox.fetch('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');
  assert.equal(res.status, 200);
  const body = await res.text();
  assert(body.includes('adsbygoogle'));
});

test('anti-adblock spoofs bait element dimensions and computed styles when hidden', () => {
  const { sandbox, FakeElement } = createHarness();
  const bait = new FakeElement('DIV', 'ad-banner adsbox adsbygoogle');
  assert.equal(bait.offsetHeight, 250);
  assert.equal(bait.offsetWidth, 300);
  assert.equal(bait.offsetParent, sandbox.document.body);
  assert.equal(bait.getBoundingClientRect().height, 250);
  const style = sandbox.getComputedStyle(bait);
  assert.equal(style.display, 'block');
  assert.equal(style.getPropertyValue('display'), 'block');

  const normalDiv = new FakeElement('DIV', 'article-card');
  assert.equal(normalDiv.offsetHeight, 0);
  assert.equal(sandbox.getComputedStyle(normalDiv).display, 'none');
});

test('shortlink countdowns keep their real duration so the server never answers "Bad Request"', () => {
  const { sandbox, intervals, timeouts } = createHarness();
  sandbox.app_vars = { counter_value: 10, force_disable_adblock: '1', get_link: 'Get Link' };
  // counter_value=0 made AdLinkFly show "-1 Seconds" and request the link before the server-side wait.
  assert.equal(sandbox.app_vars.counter_value, 10);
  assert.equal(sandbox.app_vars.force_disable_adblock, '0');
  sandbox.blurred = true;
  assert.equal(sandbox.blurred, false);

  const t0 = sandbox.Date.now();
  sandbox.setInterval(function countdownTick() {}, 1000);
  sandbox.setTimeout(function unlockGetLink() {}, 10000);
  assert.equal(intervals[0].delay, 1000);
  assert.equal(timeouts[0].delay, 10000);
  assert(sandbox.Date.now() - t0 < 50, 'the clock is not moved forward');

  // Adblock-detector polling is still parked.
  sandbox.setInterval(function checkAdblockUser() {}, 2000);
  assert.equal(intervals[1].delay, 60000);
});

test('pausing blockAI on a site restores the page values set before the policy arrived', () => {
  const { sandbox, listeners } = createHarness();
  sandbox.app_vars = { counter_value: 10, force_disable_adblock: '1' };
  sandbox.blurred = true;
  listeners['blockAI:policy']({ detail: { ads: false } });
  assert.equal(sandbox.app_vars.force_disable_adblock, '1');
  assert.equal(sandbox.app_vars.counter_value, 10);
  assert.equal(sandbox.blurred, true);
});

test('adblock detector pattern matches real wording, not lookalike strings',()=>{
  const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../anti-adblock.js'),'utf8');
  const literal=src.match(/AD_DETECT_CODE_PATTERN = (.+);/)[1];const re=eval(literal);
  for(const s of ['alert("Ads Blocker Detected!!!")','ad blocker detected','adblocker detected','We have detected that you are using extensions','checkAdblockUser()'])assert.equal(re.test(s),true,s);
  for(const s of ['roads blockers detected nothing'.replace('roads ','wes '),'setTimeout(tick,1000)','weshavesdetected'])assert.equal(re.test(s),false,s);
});
