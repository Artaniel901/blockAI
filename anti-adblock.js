// blockAI Anti-Adblock Defuser
// Shortlink countdowns are deliberately NOT accelerated: AdLinkFly-style servers verify the wait themselves and
// answer "Bad Request" when the link is requested early (the countdown also showed -1 after counter_value=0).
(() => {
  'use strict';
  const origin = location.hostname || (() => {
    try { return new URL(location.ancestorOrigins?.[0] || document.referrer).hostname; } catch { return ''; }
  })();
  const essentialSite = /(^|\.)(?:go\.id|mil\.id|desa\.id|gov|mil|gov\.(?:uk|au|sg|my|in|br|ph)|go\.(?:th|jp|kr)|gc\.ca|gouv\.fr|gob\.mx|europa\.eu|tosspayments\.com|toss\.im|midtrans\.com|veritrans\.co\.id|xendit\.co|doku\.com|finpay\.co\.id|faspay\.co\.id|oyindonesia\.com|nicepay\.co\.id|prismalink\.co\.id|espay\.id|stripe\.com|paypal\.com|adyen\.com|checkout\.com|braintreegateway\.com)$/i.test(origin);
  if (essentialSite) return;
  // YouTube checks its own ad delivery: spoofed detector globals or faked ad responses there trip its ad-blocker
  // warning. Stay out of YouTube pages, YouTube players embedded elsewhere and every frame inside a YouTube page.
  const frameHosts = [origin, ...[...(location.ancestorOrigins || [])].map(value => {
    try { return new URL(value).hostname; } catch { return ''; }
  })];
  if (frameHosts.some(name => /(^|\.)(?:youtube\.com|youtube-nocookie\.com|youtubekids\.com)$/i.test(name))) return;

  let enabled = true;
  document.addEventListener('blockAI:policy', event => {
    if (typeof event.detail?.ads === 'boolean') enabled = event.detail.ads;
  });

  // 1. Spoof global ad-SDK, AdLinkFly app_vars, window.blurred, and anti-adblock detector variables
  const adByGoogleStub = {
    loaded: true,
    push() { return 0; }
  };
  try {
    let currentAdsByGoogle = globalThis.adsbygoogle;
    if (Array.isArray(currentAdsByGoogle)) {
      currentAdsByGoogle.loaded = true;
      currentAdsByGoogle.push = function () { return 0; };
    } else {
      currentAdsByGoogle = adByGoogleStub;
    }
    Object.defineProperty(globalThis, 'adsbygoogle', {
      configurable: true,
      enumerable: true,
      get() { return currentAdsByGoogle; },
      set(val) {
        if (val && typeof val === 'object') {
          try { val.loaded = true; val.push = function () { return 0; }; } catch {}
          currentAdsByGoogle = val;
        }
      }
    });
  } catch {}

  // AdLinkFly `app_vars`: only the adblock lock is lifted, read-time and policy-aware. The page's own object is never
  // mutated, so a site paused in blockAI (policy arrives after document_start) gets its original values back.
  function patchAppVars(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    try {
      return new Proxy(obj, {
        get(target, prop) {
          if (enabled && prop === 'force_disable_adblock') return '0';
          return Reflect.get(target, prop);
        }
      });
    } catch {
      return obj;
    }
  }
  try {
    let currentAppVars = patchAppVars(globalThis.app_vars);
    Object.defineProperty(globalThis, 'app_vars', {
      configurable: true,
      enumerable: true,
      get() { return currentAppVars; },
      set(val) { currentAppVars = patchAppVars(val); }
    });
  } catch {}

  // Prevent window.blurred from pausing AdLinkFly / shortlink countdowns when user switches tabs or snips screen
  try {
    let blurredValue = globalThis.blurred;
    Object.defineProperty(globalThis, 'blurred', {
      configurable: true,
      enumerable: true,
      get() { return enabled ? false : blurredValue; },
      set(val) { blurredValue = val; }
    });
  } catch {}

  // Keep AdLinkFly anti-adblock cookie `ab` set to `2` (verified no-adblock) instead of `1` (adblock flagged)
  try {
    const cookieDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie') ||
                       Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'cookie');
    if (cookieDesc?.get && cookieDesc?.set && cookieDesc.configurable) {
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        enumerable: true,
        get() {
          const raw = Reflect.apply(cookieDesc.get, this, []);
          return enabled ? String(raw || '').replace(/(^|;\s*)ab=1(?=\s*;|$)/g, '$1ab=2') : raw;
        },
        set(val) {
          const str = String(val || '');
          const patched = enabled && /^\s*ab=1\s*(?:;|$)/i.test(str)
            ? str.replace(/^\s*ab=1/i, 'ab=2')
            : str;
          return Reflect.apply(cookieDesc.set, this, [patched]);
        }
      });
    }
  } catch {}

  const fakeDetectorClass = function () {};
  fakeDetectorClass.prototype = {
    check() { return false; },
    clearEvent() { return this; },
    emitEvent() { return this; },
    on(detected, fn) {
      if (!detected && typeof fn === 'function') { try { fn(); } catch {} }
      return this;
    },
    onDetected() { return this; },
    onNotDetected(fn) {
      if (typeof fn === 'function') { try { fn(); } catch {} }
      return this;
    },
    setOption() { return this; }
  };
  const fakeDetectorInstance = new fakeDetectorClass();

  const staticSpoofs = {
    canRunAds: true,
    isAdBlockActive: false,
    adblock: false,
    adBlockEnabled: false,
    adsBlocked: false,
    hasAdblock: false,
    google_ad_status: 1,
    BlockAdBlock: fakeDetectorClass,
    FuckAdBlock: fakeDetectorClass,
    blockAdBlock: fakeDetectorInstance,
    fuckAdBlock: fakeDetectorInstance,
    sniffAdBlock: fakeDetectorInstance
  };
  for (const [key, defaultVal] of Object.entries(staticSpoofs)) {
    try {
      const desc = Object.getOwnPropertyDescriptor(globalThis, key);
      if (!desc || desc.configurable) {
        Object.defineProperty(globalThis, key, {
          configurable: true,
          enumerable: true,
          get() { return defaultVal; },
          set() {}
        });
      }
    } catch {}
  }

  // 2. Spoof network probes to ad scripts (e.g. fetch/XHR/script to pagead2.googlesyndication.com)
  const AD_PROBE_PATTERN = /(?:googlesyndication\.com|doubleclick\.net|googleadservices\.com|adservice\.google\.com|popads\.net|adsterra\.com|propellerads\.com|\/pagead\/|\/adsbygoogle|\/show_ads\.js|\/adframe\.js|\/adblock\.js|\/ads\.js(?:\?|$))/i;
  function isAdProbeUrl(raw) {
    if (!enabled || !raw) return false;
    return AD_PROBE_PATTERN.test(String(raw));
  }

  if (typeof globalThis.fetch === 'function' && typeof Response !== 'undefined') {
    const nativeFetch = globalThis.fetch;
    globalThis.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input?.url || '');
      if (isAdProbeUrl(url)) {
        try {
          return await Reflect.apply(nativeFetch, this, arguments);
        } catch {
          return new Response('window.adsbygoogle=window.adsbygoogle||[];window.adsbygoogle.loaded=true;window.canRunAds=true;', {
            status: 200,
            statusText: 'OK',
            headers: { 'content-type': 'application/javascript; charset=utf-8' }
          });
        }
      }
      return Reflect.apply(nativeFetch, this, arguments);
    };
  }

  if (typeof XMLHttpRequest !== 'undefined') {
    const probeClients = new WeakSet();
    const nativeOpen = XMLHttpRequest.prototype.open;
    const nativeSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      if (isAdProbeUrl(url)) probeClients.add(this);
      return Reflect.apply(nativeOpen, this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      if (probeClients.has(this)) {
        this.addEventListener('error', event => {
          event.stopImmediatePropagation();
          try {
            Object.defineProperty(this, 'status', { configurable: true, get: () => 200 });
            Object.defineProperty(this, 'readyState', { configurable: true, get: () => 4 });
            Object.defineProperty(this, 'responseText', { configurable: true, get: () => '// ok' });
            Object.defineProperty(this, 'response', { configurable: true, get: () => '// ok' });
          } catch {}
          if (typeof this.onreadystatechange === 'function') { try { this.onreadystatechange(new Event('readystatechange')); } catch {} }
          if (typeof this.onload === 'function') { try { this.onload(new Event('load')); } catch {} }
          this.dispatchEvent(new Event('load'));
        }, true);
      }
      return Reflect.apply(nativeSend, this, arguments);
    };
  }

  // Intercept <script src="...adsbygoogle.js"> error events so onerror doesn't trigger "Ads Blocker Detected!!!"
  if (typeof EventTarget !== 'undefined') {
    const nativeAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === 'error' && this?.tagName === 'SCRIPT' && typeof listener === 'function') {
        const wrapped = function () {
          if (isAdProbeUrl(this?.src)) {
            if (typeof this.onload === 'function') { try { this.onload(new Event('load')); } catch {} }
            this.dispatchEvent(new Event('load'));
            return;
          }
          return Reflect.apply(listener, this, arguments);
        };
        return Reflect.apply(nativeAddEventListener, this, [type, wrapped, options]);
      }
      return Reflect.apply(nativeAddEventListener, this, arguments);
    };
  }

  if (typeof HTMLScriptElement !== 'undefined') {
    const onErrorDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'onerror') ||
                        Object.getOwnPropertyDescriptor(Element.prototype, 'onerror');
    if (onErrorDesc?.configurable) {
      Object.defineProperty(HTMLScriptElement.prototype, 'onerror', {
        configurable: true,
        enumerable: true,
        get() { return onErrorDesc.get ? Reflect.apply(onErrorDesc.get, this, []) : null; },
        set(fn) {
          if (typeof fn !== 'function') {
            if (onErrorDesc.set) Reflect.apply(onErrorDesc.set, this, [fn]);
            return;
          }
          const wrapped = function () {
            if (isAdProbeUrl(this?.src)) {
              if (typeof this.onload === 'function') { try { this.onload(new Event('load')); } catch {} }
              return;
            }
            return Reflect.apply(fn, this, arguments);
          };
          if (onErrorDesc.set) Reflect.apply(onErrorDesc.set, this, [wrapped]);
        }
      });
    }
  }

  // 3. Bait Element Geometry Spoofing (prevents offsetHeight === 0 / display === 'none' / :hidden detection)
  const BAIT_CLASS_PATTERN = /(?:^|\s)(?:adsbygoogle|adsbox|ad-banner|ad_banner|ad-box|ad_box|ad-placement|ad-placeholder|ad-container|ad-unit|ad-zone|ad-space|ad-tester|adblock-test|textads|banner-ads|banner_ad|banner-captcha|banner-inner|advertisement|pub_300x250)(?:\s|$)/i;
  function isBaitElement(node) {
    if (!enabled || !node || node.nodeType !== 1) return false;
    const tag = node.tagName;
    if (!['DIV', 'INS', 'ASIDE', 'SPAN', 'SECTION'].includes(tag)) return false;
    const cls = typeof node.className === 'string' ? node.className : '';
    const id = typeof node.id === 'string' ? node.id : '';
    if (/\b(?:banner-captcha|banner-inner|ad-banner|adsbox)\b/i.test(cls + ' ' + id)) return true;
    if (!BAIT_CLASS_PATTERN.test(cls) && !BAIT_CLASS_PATTERN.test(id)) return false;
    if (node.querySelector?.('video,iframe,canvas,main,article')) return false;
    return (node.textContent || '').trim().length <= 40;
  }

  if (typeof HTMLElement !== 'undefined') {
    for (const [prop, fakeSize] of [['offsetHeight', 250], ['clientHeight', 250], ['offsetWidth', 300], ['clientWidth', 300]]) {
      const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop) ||
                   Object.getOwnPropertyDescriptor(Element.prototype, prop);
      if (desc?.get && desc.configurable) {
        Object.defineProperty(HTMLElement.prototype, prop, {
          configurable: true,
          enumerable: desc.enumerable,
          get() {
            const actual = Reflect.apply(desc.get, this, []);
            if (actual < 25 && isBaitElement(this)) return fakeSize;
            return actual;
          }
        });
      }
    }
    const parentDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
    if (parentDesc?.get && parentDesc.configurable) {
      Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
        configurable: true,
        enumerable: parentDesc.enumerable,
        get() {
          const actual = Reflect.apply(parentDesc.get, this, []);
          if (actual === null && isBaitElement(this)) return document.body || document.documentElement;
          return actual;
        }
      });
    }
  }

  if (typeof Element !== 'undefined') {
    if (typeof Element.prototype.getBoundingClientRect === 'function') {
      const nativeRect = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () {
        const rect = Reflect.apply(nativeRect, this, arguments);
        if (rect && rect.height < 25 && isBaitElement(this)) {
          return {
            x: 10, y: 10, top: 10, left: 10, right: 310, bottom: 260, width: 300, height: 250,
            toJSON() { return this; }
          };
        }
        return rect;
      };
    }
    if (typeof Element.prototype.getClientRects === 'function') {
      const nativeRects = Element.prototype.getClientRects;
      Element.prototype.getClientRects = function () {
        const rects = Reflect.apply(nativeRects, this, arguments);
        if ((!rects || rects.length === 0) && isBaitElement(this)) {
          return [this.getBoundingClientRect()];
        }
        return rects;
      };
    }
  }

  if (typeof globalThis.getComputedStyle === 'function') {
    const nativeGetComputedStyle = globalThis.getComputedStyle;
    globalThis.getComputedStyle = function (el, pseudo) {
      const style = Reflect.apply(nativeGetComputedStyle, this, arguments);
      if (!pseudo && isBaitElement(el)) {
        return new Proxy(style, {
          get(target, prop) {
            if (prop === 'display') return 'block';
            if (prop === 'visibility') return 'visible';
            if (prop === 'opacity') return '1';
            if (prop === 'height') return '250px';
            if (prop === 'width') return '300px';
            if (prop === 'getPropertyValue') {
              return function (name) {
                const key = String(name || '').toLowerCase();
                if (key === 'display') return 'block';
                if (key === 'visibility') return 'visible';
                if (key === 'opacity') return '1';
                if (key === 'height') return '250px';
                if (key === 'width') return '300px';
                return Reflect.apply(target.getPropertyValue, target, arguments);
              };
            }
            const value = Reflect.get(target, prop);
            return typeof value === 'function' ? value.bind(target) : value;
          }
        });
      }
      return style;
    };
  }

  // 4. Anti-adblock polling and shortlink focus handling. Countdown timers keep their real duration and the
  // #go-link form is left for the site to submit when its own timer ends.
  const skipTimerHost = /(^|.)(?:youtube.com|youtube-nocookie.com|google.com|gstatic.com|googleapis.com|github.com|microsoft.com|live.com|office.com|apple.com|cloudflare.com)$/i.test(origin);
  if (!skipTimerHost) {
    const AD_DETECT_CODE_PATTERN = /(?:ads?[ \t\r\n]*blockers?[ \t\r\n]*detected|we[ \t\r\n]+have[ \t\r\n]+detected[ \t\r\n]+that[ \t\r\n]+you[ \t\r\n]+are[ \t\r\n]+using[ \t\r\n]+extensions|checkAdblockUser|checkAdsbypasserUser|fuckadblock|blockadblock|isAdBlockActive|canRunAds)/i;

    function isShortlinkGateContext() {
      if (typeof globalThis.app_vars === 'object' && globalThis.app_vars !== null) return true;
      if (!document.body) return false;
      return !!document.querySelector('#go-link, #btn-main, #get-link, a.get-link, .get-link, #wpsafe-link, #wpsafe-btn, #countdown, .countdown, #timer, .timer, .banner-page, .interstitial-page, [id*="countdown" i], [class*="countdown" i]');
    }

    // Only timers whose code is an adblock detector are parked; every other timer runs untouched.
    for (const name of ['setInterval', 'setTimeout']) {
      const native = globalThis[name];
      if (typeof native !== 'function') continue;
      globalThis[name] = function (handler) {
        if (enabled && typeof handler === 'function' && AD_DETECT_CODE_PATTERN.test(Function.prototype.toString.call(handler))) {
          return Reflect.apply(native, this, [() => {}, 60000]);
        }
        return Reflect.apply(native, this, arguments);
      };
    }

    // Keep document focus active on shortlink pages so countdowns don't pause while the user switches tabs.
    // Real time still passes, so the server-side wait check is satisfied.
    try {
      const nativeHasFocus = Document.prototype.hasFocus;
      Document.prototype.hasFocus = function () {
        if (enabled && isShortlinkGateContext()) return true;
        return Reflect.apply(nativeHasFocus, this, arguments);
      };
    } catch {}
  }
})();
