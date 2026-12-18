// Canvas frames stay local. OpenCV is the separately licensed numeric runtime.
export class Vision {
  constructor(cv, title, indicator) {
    this.cv = cv;
    this.titles = [];
    this.icons = [];
    const baseTitle = cv.matFromArray(
      title.height,
      title.width,
      cv.CV_8UC1,
      title.pixels,
    );
    const baseIcon = cv.matFromArray(
      indicator.height,
      indicator.width,
      cv.CV_8UC1,
      indicator.pixels,
    );
    try {
      for (const scale of [
        ...Array.from({ length: 31 }, (_, i) => 0.5 + i * 0.05),
        1280 / 1366,
      ]) {
        const resized = new cv.Mat(),
          blurred = new cv.Mat();
        cv.resize(
          baseTitle,
          resized,
          new cv.Size(0, 0),
          scale,
          scale,
          cv.INTER_LINEAR,
        );
        cv.GaussianBlur(resized, blurred, new cv.Size(3, 3), 0.7);
        resized.delete();
        this.titles.push(blurred);
      }
      for (let i = 8; i <= 20; i++) {
        const resized = new cv.Mat();
        cv.resize(
          baseIcon,
          resized,
          new cv.Size(0, 0),
          i / 10,
          i / 10,
          cv.INTER_AREA,
        );
        this.icons.push(resized);
      }
    } finally {
      baseTitle.delete();
      baseIcon.delete();
    }
  }
  dispose() {
    for (const mat of [...this.titles, ...this.icons]) mat.delete();
    this.titles = [];
    this.icons = [];
  }
  grayscale(frame) {
    const source = this.cv.matFromImageData(frame),
      gray = new this.cv.Mat();
    try {
      this.cv.cvtColor(source, gray, this.cv.COLOR_RGBA2GRAY);
      return gray;
    } finally {
      source.delete();
    }
  }
  hasTitle(gray, rect) {
    const cv = this.cv,
      { x, y, width: w, height: h } = rect;
    const left = Math.max(0, x - Math.round(w * 0.1));
    const top = Math.max(0, y - Math.round(h * 0.55));
    const right = Math.min(gray.cols, x + Math.round(w * 0.65));
    const bottom = Math.min(gray.rows, y + Math.round(h * 0.14));
    if (right <= left || bottom <= top) return false;
    const region = gray.roi(new cv.Rect(left, top, right - left, bottom - top));
    const blurred = new cv.Mat(),
      scores = new cv.Mat();
    try {
      cv.GaussianBlur(region, blurred, new cv.Size(3, 3), 0.7);
      for (const template of this.titles) {
        if (template.cols > blurred.cols || template.rows > blurred.rows)
          continue;
        cv.matchTemplate(blurred, template, scores, cv.TM_CCOEFF_NORMED);
        if (cv.minMaxLoc(scores).maxVal >= 0.8) return true;
      }
      return false;
    } finally {
      region.delete();
      blurred.delete();
      scores.delete();
    }
  }
  hasFourSides(gray, r, loose = false) {
    const cv = this.cv,
      pad = Math.max(
        loose ? 4 : 2,
        Math.round(r.width * (loose ? 0.025 : 0.015)),
      );
    const left = Math.max(0, r.x - pad),
      top = Math.max(0, r.y - pad);
    const area = gray.roi(
      new cv.Rect(
        left,
        top,
        Math.min(gray.cols, r.x + r.width + pad) - left,
        Math.min(gray.rows, r.y + r.height + pad) - top,
      ),
    );
    const edges = new cv.Mat();
    try {
      cv.Canny(area, edges, 20, 60);
      const edgeData = edges.data,
        edgeWidth = edges.cols,
        edgeHeight = edges.rows;
      const x = r.x - left,
        y = r.y - top;
      const side = (from, to, at, horizontal) => {
        let hits = 0;
        for (let pos = from; pos < to; pos++) {
          for (let offset = at - pad; offset <= at + pad; offset++) {
            const xx = horizontal ? pos : offset,
              yy = horizontal ? offset : pos;
            if (
              xx >= 0 &&
              yy >= 0 &&
              xx < edgeWidth &&
              yy < edgeHeight &&
              edgeData[yy * edgeWidth + xx]
            ) {
              hits++;
              break;
            }
          }
        }
        return to > from && hits / (to - from) >= 0.7;
      };
      return (
        side(x + pad, x + r.width - pad, y, true) &&
        side(x + pad, x + r.width - pad, y + r.height, true) &&
        side(y + pad, y + r.height - pad, x, false) &&
        side(y + pad, y + r.height - pad, x + r.width, false)
      );
    } finally {
      area.delete();
      edges.delete();
    }
  }
  textureCoverage(gray, r) {
    const cv = this.cv;
    const x = r.x + Math.floor(r.width * 0.08),
      y = r.y + Math.floor(r.height * 0.12);
    const area = gray.roi(
      new cv.Rect(
        x,
        y,
        r.x + Math.floor(r.width * 0.92) - x,
        r.y + Math.floor(r.height * 0.82) - y,
      ),
    );
    const normalized = new cv.Mat();
    try {
      cv.resize(area, normalized, new cv.Size(160, 120), 0, 0, cv.INTER_AREA);
      cv.normalize(normalized, normalized, 0, 255, cv.NORM_MINMAX);
      const pixels = normalized.data;
      let textured = 0;
      for (let by = 0; by < 6; by++)
        for (let bx = 0; bx < 8; bx++) {
          let sum = 0,
            squares = 0;
          for (let dy = 0; dy < 20; dy++)
            for (let dx = 0; dx < 20; dx++) {
              const v = pixels[(by * 20 + dy) * 160 + bx * 20 + dx];
              sum += v;
              squares += v * v;
            }
          if (squares / 400 - (sum / 400) ** 2 > 324) textured++;
        }
      return textured / 48;
    } finally {
      area.delete();
      normalized.delete();
    }
  }
  gameBody(gray, r) {
    const cv = this.cv,
      region = gray.roi(new cv.Rect(r.x, r.y, r.width, r.height)),
      scaled = new cv.Mat();
    try {
      if (r.width > 900)
        cv.resize(
          region,
          scaled,
          new cv.Size(750, Math.max(1, Math.round((r.height * 750) / r.width))),
        );
      else region.copyTo(scaled);
      cv.normalize(scaled, scaled, 0, 255, cv.NORM_MINMAX);
      const pixels = scaled.data,
        w = scaled.cols,
        h = scaled.rows;
      const longest = (bits) => {
        let start = 0,
          best = null;
        for (let i = 0; i <= bits.length; i++) {
          if (i === bits.length || !bits[i]) {
            if (i > start && (!best || i - start > best[1] - best[0]))
              best = [start, i];
            start = i + 1;
          }
        }
        return best;
      };
      const left = Math.floor(w * 0.1),
        right = Math.floor(w * 0.9);
      const rows = longest(
        Array.from({ length: h }, (_, y) => {
          let edges = 0;
          for (let x = left; x < right - 1; x++)
            if (Math.abs(pixels[y * w + x + 1] - pixels[y * w + x]) > 7)
              edges++;
          return edges / (right - left - 1) > 0.12;
        }),
      );
      if (!rows) return null;
      const cols = longest(
        Array.from({ length: w }, (_, x) => {
          let edges = 0;
          for (let y = rows[0]; y < rows[1] - 1; y++)
            if (Math.abs(pixels[(y + 1) * w + x] - pixels[y * w + x]) > 7)
              edges++;
          return edges / (rows[1] - rows[0] - 1) > 0.12;
        }),
      );
      if (!cols) return null;
      const x = Math.round((cols[0] * r.width) / w),
        y = Math.round((rows[0] * r.height) / h),
        width = Math.round((cols[1] * r.width) / w) - x,
        height = Math.round((rows[1] * r.height) / h) - y;
      if (
        width >= r.width * 0.97 &&
        height >= r.height * 0.97 &&
        r.width / r.height >= 1.35 &&
        r.width / r.height <= 1.65
      ) {
        const pad = Math.max(1, Math.round(r.width / 750));
        return {
          x: r.x + pad,
          y: r.y + pad,
          width: r.width - pad * 2,
          height: r.height - pad * 2,
        };
      }
      return width >= r.width * 0.85 &&
        height >= r.height * 0.65 &&
        width / height >= 1.35 &&
        width / height <= 1.65
        ? { x: r.x + x, y: r.y + y, width, height }
        : null;
    } finally {
      region.delete();
      scaled.delete();
    }
  }
  hasPanel(gray, r) {
    const pad = Math.max(4, Math.round(r.width * 0.025));
    if (
      r.x < pad ||
      r.y < pad ||
      r.x + r.width + pad > gray.cols ||
      r.y + r.height + pad > gray.rows ||
      !this.hasFourSides(gray, r, true)
    )
      return false;
    const band = Math.max(4, Math.round(r.width * 0.012)),
      { x, y, width: w, height: h } = r;
    const sides = [
      [x - band, y + band, x - 1, y + h - band, false],
      [x + w + 1, y + band, x + w + band, y + h - band, false],
      [x + band, y - band, x + w - band, y - 1, true],
      [x + band, y + h + 1, x + w - band, y + h + band, true],
    ];
    const pixels = gray.data,
      stride = gray.step[0];
    const deviation = (a) => {
      const mean = a.reduce((s, n) => s + n, 0) / a.length;
      return Math.sqrt(a.reduce((s, n) => s + (n - mean) ** 2, 0) / a.length);
    };
    let flatSides = 0;
    for (const [x0, y0, x1, y1, horizontal] of sides) {
      const length = horizontal ? x1 - x0 : y1 - y0,
        depth = horizontal ? y1 - y0 : x1 - x0;
      if (length <= 0 || depth < 2) return false;
      const adjacent = Array.from({ length: depth - 1 }, () => []),
        medians = [];
      for (let i = 0; i < length; i++) {
        const values = Array.from(
          { length: depth },
          (_, j) =>
            pixels[
              (y0 + (horizontal ? j : i)) * stride + x0 + (horizontal ? i : j)
            ],
        );
        for (let j = 0; j < depth - 1; j++)
          adjacent[j].push((values[j] + values[j + 1]) / 2);
        values.sort((a, b) => a - b);
        medians.push(
          (values[Math.floor((depth - 1) / 2)] +
            values[Math.floor(depth / 2)]) /
            2,
        );
      }
      if (Math.min(...adjacent.map(deviation)) > 6) return false;
      if (deviation(medians) <= 8) flatSides++;
    }
    return flatSides >= 3;
  }
  dialogs(frame, loose = false) {
    const cv = this.cv,
      gray = this.grayscale(frame),
      edges = new cv.Mat();
    const contours = new cv.MatVector(),
      hierarchy = new cv.Mat();
    const result = { kinds: [], boxes: [] };
    try {
      cv.Canny(gray, edges, 35, 100);
      cv.findContours(
        edges,
        contours,
        hierarchy,
        cv.RETR_LIST,
        cv.CHAIN_APPROX_SIMPLE,
      );
      const w = frame.width,
        h = frame.height;
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i),
          r = cv.boundingRect(contour);
        contour.delete();
        const ratio = r.width / r.height;
        const small =
          r.width >= Math.min(180, w * 0.08) &&
          r.width <= w * 0.75 &&
          r.height >= Math.min(160, h * 0.15) &&
          r.height <= h * 0.9 &&
          ratio >= 0.9 &&
          ratio <= 1.65;
        const game =
          r.width >= Math.max(Math.min(180, w * 0.08), w * 0.16) &&
          r.width <= w * 0.9 &&
          r.height >= Math.min(160, h * 0.12) &&
          r.height <= h * 0.9 &&
          ratio >= 1.05 &&
          ratio <= 1.65;
        if (
          (!small && !game) ||
          Math.abs(r.x + r.width / 2 - w / 2) > w * 0.06 ||
          Math.abs(r.y + r.height / 2 - h / 2) > h * 0.15
        )
          continue;
        if ((!loose && !this.hasTitle(gray, r)) || !this.hasFourSides(gray, r))
          continue;
        const texture = this.textureCoverage(gray, r);
        const kind =
          small && texture <= 0.7
            ? "small"
            : game && texture >= 0.75
              ? "game"
              : null;
        if (kind && !result.kinds.includes(kind)) {
          if (loose) {
            const panel = kind === "game" ? this.gameBody(gray, r) : r;
            if (!panel || !this.hasPanel(gray, panel)) continue;
          }
          result.kinds.push(kind);
          result.boxes.push({ x: r.x, y: r.y, w: r.width, h: r.height, kind });
        }
        if (result.kinds.length === 2) break;
      }
      return result;
    } finally {
      gray.delete();
      edges.delete();
      contours.delete();
      hierarchy.delete();
    }
  }
  indicator(frame) {
    const cv = this.cv,
      left = Math.floor(frame.width * 0.86);
    const source = this.grayscale(frame);
    const area = source.roi(
      new cv.Rect(left, 0, frame.width - left, Math.min(72, frame.height)),
    );
    const scores = new cv.Mat();
    let best = { score: 0, visible: false };
    try {
      for (const template of this.icons) {
        if (template.rows > area.rows || template.cols > area.cols) continue;
        cv.matchTemplate(area, template, scores, cv.TM_CCOEFF_NORMED);
        const top = scores.roi(
          new cv.Rect(0, 0, scores.cols, Math.min(7, scores.rows)),
        );
        const match = cv.minMaxLoc(top);
        top.delete();
        if (match.maxVal > best.score)
          best = {
            score: match.maxVal,
            x: left + match.maxLoc.x,
            y: match.maxLoc.y,
            w: template.cols,
            h: template.rows,
            kind: "indicator",
          };
      }
      best.visible = best.score >= 0.6;
      return best;
    } finally {
      source.delete();
      area.delete();
      scores.delete();
    }
  }
}
