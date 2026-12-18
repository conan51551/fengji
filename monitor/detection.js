// Independently implemented pixel heuristics, template correlation and relative tracking.
export function regionStats(
  frame,
  rect = { x: 0, y: 0, w: frame.width, h: frame.height },
  step = 4,
) {
  let n = 0,
    dark = 0,
    dark70 = 0,
    gray = 0,
    sum = 0,
    maxSum = 0,
    square = 0,
    blue = 0,
    yellow = 0,
    neutral = 0,
    warm = 0;
  for (
    let y = Math.max(0, Math.round(rect.y));
    y < Math.min(frame.height, rect.y + rect.h);
    y += step
  )
    for (
      let x = Math.max(0, Math.round(rect.x));
      x < Math.min(frame.width, rect.x + rect.w);
      x += step
    ) {
      const i = (y * frame.width + x) * 4,
        r = frame.data[i],
        g = frame.data[i + 1],
        b = frame.data[i + 2],
        hi = Math.max(r, g, b),
        lo = Math.min(r, g, b),
        v = (r + g + b) / 3;
      n++;
      sum += v;
      maxSum += hi;
      square += v * v;
      if (hi <= 25) dark++;
      if (hi <= 70) dark70++;
      if (v >= 95 && v <= 210 && hi - lo <= 10) gray++;
      if (b >= 140 && g >= 90 && r <= 110 && b >= g + 18 && g >= r + 18) blue++;
      if (r >= 155 && g >= 85 && b <= 100 && r >= g + 20 && g >= b + 15)
        yellow++;
      if (hi >= 180 && hi - lo <= 25) neutral++;
      if (r >= 165 && g >= 90 && b >= 45 && r >= g + 12 && g >= b + 8) warm++;
    }
  const mean = sum / (n || 1);
  return {
    dark: dark / (n || 1),
    dark70: dark70 / (n || 1),
    gray: gray / (n || 1),
    mean,
    maxMean: maxSum / (n || 1),
    deviation: Math.sqrt(Math.max(0, square / (n || 1) - mean * mean)),
    blue: blue / (n || 1),
    yellow: yellow / (n || 1),
    neutral: neutral / (n || 1),
    warm: warm / (n || 1),
  };
}
// HP then MP bars near the bottom distinguish gameplay from the login backdrop.
export function hasGameplayStatusBars(frame) {
  const { width: w, height: h, data } = frame;
  const minRed = Math.max(8, Math.round(w * 0.035));
  const minBlue = Math.max(4, Math.round(w * 0.012));
  let matchingRows = 0;
  for (let y = Math.round(h * 0.9); y < h; y += 2) {
    let redRun = 0,
      blueRun = 0,
      redEnd = -1,
      matched = false;
    for (let x = Math.round(w * 0.25); x < Math.round(w * 0.72); x++) {
      const i = (y * w + x) * 4;
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      redRun = r >= 100 && r > g * 1.35 && r > b * 1.25 ? redRun + 1 : 0;
      blueRun = b >= 95 && b > r * 1.25 && b > g * 1.1 ? blueRun + 1 : 0;
      if (redRun >= minRed) redEnd = x;
      if (
        blueRun >= minBlue &&
        redEnd >= 0 &&
        x - blueRun + 1 - redEnd <= w * 0.14
      ) {
        matched = true;
        break;
      }
    }
    matchingRows = matched ? matchingRows + 1 : 0;
    if (matchingRows >= 2) return true;
  }
  return false;
}
export function detectLoginScreen(frame, text = "") {
  const rect = (x, y, w, h) => ({
    x: Math.round(x * frame.width),
    y: Math.round(y * frame.height),
    w: Math.round(w * frame.width),
    h: Math.round(h * frame.height),
  });
  const ageRect = rect(0.8, 0.025, 0.14, 0.25);
  const logoRect = rect(0.01, 0.61, 0.24, 0.37);
  const age = regionStats(frame, ageRect, 3);
  const logo = regionStats(frame, logoRect, 3);
  const gameplay = hasGameplayStatusBars(frame);
  // Regional dark outlines use 70; the whole-frame black-screen threshold stays 25.
  const pixelMatch =
    age.blue >= 0.08 &&
    age.neutral >= 0.18 &&
    age.dark70 >= 0.015 &&
    logo.yellow >= 0.14 &&
    logo.dark70 >= 0.1;
  const textMatch = /(?:账号|帳號).*(?:密码|密碼)|LOGIN|登[录入]游戏/i.test(
    text,
  );
  return {
    visible: !gameplay && (pixelMatch || textMatch),
    pixelMatch,
    gameplay,
    age,
    logo,
    ageRect,
    logoRect,
  };
}
export function frameSignals(frame, text = "") {
  const w = frame.width,
    h = frame.height,
    whole = regionStats(frame),
    center = regionStats(frame, {
      x: w * 0.34,
      y: h * 0.34,
      w: w * 0.32,
      h: h * 0.32,
    }),
    kinds = [],
    boxes = [];
  const black = whole.dark >= 0.88 && whole.maxMean <= 40;
  if (
    (whole.gray >= 0.9 &&
      whole.mean >= 95 &&
      whole.mean <= 210 &&
      whole.deviation <= 22) ||
    (center.gray >= 0.92 &&
      center.mean >= 95 &&
      center.mean <= 210 &&
      center.deviation <= 18 &&
      whole.gray >= 0.65)
  )
    kinds.push("unresponsive");
  const warmRatio = (x, y, rw, rh) => {
    const r = {
      x: Math.round(x * w),
      y: Math.round(y * h),
      w: Math.round(rw * w),
      h: Math.round(rh * h),
    };
    const px = Math.floor(r.w * 0.03),
      py = Math.floor(r.h * 0.05);
    return regionStats(
      frame,
      { x: r.x + px, y: r.y + py, w: r.w - 2 * px, h: r.h - 2 * py },
      2,
    ).warm;
  };
  if (
    (warmRatio(0.39, 0.39, 0.22, 0.22) >= 0.88 &&
      warmRatio(0.34, 0.35, 0.32, 0.3) >= 0.65) ||
    /服务器.*(?:断开|连接|错误)|连接.*(?:中断|失败)|disconnected|connection.*(?:lost|error)/i.test(
      text,
    )
  ) {
    kinds.push("disconnect");
    boxes.push({
      x: w * 0.34,
      y: h * 0.35,
      w: w * 0.32,
      h: h * 0.3,
      kind: "disconnect",
    });
  }
  const login = detectLoginScreen(frame, text);
  if (login.visible) {
    kinds.push("login");
    if (login.pixelMatch)
      boxes.push(
        { ...login.ageRect, kind: "login" },
        { ...login.logoRect, kind: "login" },
      );
  }
  if (/测谎|測謊|lie detector|输入.*(?:图片|验证)|请输入.*字符/i.test(text)) {
    kinds.push("game");
    boxes.push({
      x: w * 0.25,
      y: h * 0.2,
      w: w * 0.5,
      h: h * 0.6,
      kind: "game",
    });
  } else if (
    /倒计时|倒數|测谎.*秒|驗證.*秒|lie test|verification/i.test(text)
  ) {
    kinds.push("small");
    boxes.push({
      x: w * 0.3,
      y: h * 0.25,
      w: w * 0.4,
      h: h * 0.5,
      kind: "small",
    });
  }
  return { kinds, black, boxes, whole };
}
export function grayFrame(frame) {
  const pixels = new Float32Array(frame.width * frame.height);
  for (let i = 0; i < pixels.length; i++)
    pixels[i] =
      frame.data[4 * i] * 0.299 +
      frame.data[4 * i + 1] * 0.587 +
      frame.data[4 * i + 2] * 0.114;
  return { width: frame.width, height: frame.height, pixels };
}
export function cropTemplate(frame, r) {
  const x = Math.max(0, Math.round(r.x)),
    y = Math.max(0, Math.round(r.y)),
    w = Math.min(frame.width - x, Math.round(r.w)),
    h = Math.min(frame.height - y, Math.round(r.h));
  const pixels = new Float32Array(w * h);
  for (let yy = 0; yy < h; yy++)
    for (let xx = 0; xx < w; xx++)
      pixels[yy * w + xx] = frame.pixels[(yy + y) * frame.width + xx + x];
  return { width: w, height: h, pixels, x, y };
}
export function matchTemplate(frame, template, region, step = 3) {
  const w = template.width,
    h = template.height,
    points = [];
  let mean = 0,
    den = 0;
  const sample = Math.max(1, Math.floor(Math.sqrt((w * h) / 100)));
  for (let y = 0; y < h; y += sample)
    for (let x = 0; x < w; x += sample) {
      const v = template.pixels[y * w + x];
      points.push({ x, y, v });
      mean += v;
    }
  mean /= points.length;
  for (const p of points) {
    p.v -= mean;
    den += p.v * p.v;
  }
  if (den < 1) return { score: 0, gap: 0, x: region.x, y: region.y };
  let best = { score: -1, x: 0, y: 0 },
    second = -1;
  const x0 = Math.max(0, Math.floor(region.x)),
    y0 = Math.max(0, Math.floor(region.y)),
    x1 = Math.min(frame.width - w, Math.floor(region.x + region.w - w)),
    y1 = Math.min(frame.height - h, Math.floor(region.y + region.h - h));
  const offsets = new Int32Array(points.map((p) => p.y * frame.width + p.x)),
    values = new Float32Array(points.map((p) => p.v)),
    count = points.length;
  const nx = Math.max(0, Math.floor((x1 - x0) / step) + 1),
    ny = Math.max(0, Math.floor((y1 - y0) / step) + 1),
    scores = new Float32Array(nx * ny);
  let idx = 0;
  function scoreAt(x, y) {
    let s = 0,
      q = 0,
      num = 0;
    const origin = y * frame.width + x;
    for (let i = 0; i < count; i++) {
      const v = frame.pixels[origin + offsets[i]];
      s += v;
      q += v * v;
      num += values[i] * v;
    }
    return Math.min(
      1,
      num / Math.sqrt(Math.max(1, den * (q - (s * s) / count))),
    );
  }
  for (let y = y0; y <= y1; y += step)
    for (let x = x0; x <= x1; x += step) {
      const score = scoreAt(x, y);
      scores[idx++] = score;
      if (score > best.score) best = { score, x, y };
    }
  const base = { ...best };
  for (
    let y = Math.max(y0, base.y - step);
    y <= Math.min(y1, base.y + step);
    y++
  )
    for (
      let x = Math.max(x0, base.x - step);
      x <= Math.min(x1, base.x + step);
      x++
    ) {
      const score = scoreAt(x, y);
      if (score > best.score) best = { score, x, y };
    }
  idx = 0;
  for (let y = y0; y <= y1; y += step)
    for (let x = x0; x <= x1; x += step) {
      const value = scores[idx++];
      if (Math.abs(x - best.x) > w * 0.5 || Math.abs(y - best.y) > h * 0.5)
        second = Math.max(second, value);
    }
  return { ...best, gap: best.score - second, w, h };
}
export class PlatformTracker {
  constructor() {
    this.clear();
  }
  clear() {
    this.templates = null;
    this.since = null;
    this.missingSince = null;
    this.status = "未设置选区";
  }
  set(frame, rects) {
    const f = grayFrame(frame);
    this.templates = rects.map((r) => cropTemplate(f, r));
    this.size = [frame.width, frame.height];
    this.since = null;
    this.status = "三处选区已记录";
  }
  update(frame, t, config) {
    if (!this.templates) return { fall: false, boxes: [] };
    if (frame.width !== this.size[0] || frame.height !== this.size[1]) {
      this.clear();
      this.status = "分辨率已改变，请重新框选";
      return { fall: false, boxes: [] };
    }
    const f = grayFrame(frame);
    const matches = this.templates.map((tmp, i) =>
      matchTemplate(
        f,
        tmp,
        {
          x: tmp.x - 180,
          y: tmp.y - 200,
          w: tmp.width + 360,
          h: tmp.height + 480,
        },
        1,
      ),
    );
    const reliable = matches.every(
      (m, i) =>
        m.score >=
          (i === 2 ? config.nameThreshold : config.referenceThreshold) &&
        m.gap >= (i === 2 ? config.nameGap : config.referenceGap),
    );
    if (!reliable) {
      this.missingSince ??= t;
      this.since = null;
      this.status =
        t - this.missingSince >= config.lostSeconds * 1000
          ? "目标丢失，请检查名字和参照物"
          : "匹配置信度不足，暂停确认";
      return { fall: false, boxes: matches };
    }
    this.missingSince = null;
    const motion = matches.map((m, i) => ({
      x: m.x - this.templates[i].x,
      y: m.y - this.templates[i].y,
    }));
    if (
      Math.hypot(motion[0].x - motion[1].x, motion[0].y - motion[1].y) >
      config.motionTolerance
    ) {
      this.since = null;
      this.status = "两处地形位移不一致，暂停确认";
      return { fall: false, boxes: matches };
    }
    const drop = motion[2].y - (motion[0].y + motion[1].y) / 2;
    if (drop >= config.fallDistance) {
      this.since ??= t;
    } else this.since = null;
    const fall =
      this.since !== null && t - this.since >= config.confirmSeconds * 1000;
    this.status = fall
      ? `检测到平台掉落 ${Math.round(drop)} 像素`
      : `相对下落 ${Math.round(drop)} 像素${this.since !== null ? " · 持续确认中" : ""}`;
    return { fall, boxes: matches, drop };
  }
}
