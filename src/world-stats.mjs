const sampleLimit = 4096;
const chartLimit = 520;

const metrics = [
  {
    id: "population",
    label: "Living creatures",
    value: (world) => world.creatures.length,
    format: (value) => String(value),
  },
  {
    id: "food",
    label: "Available food",
    unit: "Full fruit equivalents",
    sampleEverySecond: true,
    value: (world) => world.food.reduce((total, fruit) =>
      total + (fruit.ready && fruit.reservedBy === null ? fruit.portion : 0), 0),
    format: (value) => Number(value.toFixed(2)).toString(),
  },
];

function summarize(points, groupSize) {
  const reduced = [];
  for (let start = 0; start < points.length; start += groupSize) {
    const end = Math.min(start + groupSize, points.length) - 1;
    let min = start, max = start;
    for (let i = start + 1; i <= end; i++) {
      if (points[i].value < points[min].value) min = i;
      if (points[i].value > points[max].value) max = i;
    }
    const indexes = [...new Set([start, min, max, end])].sort((a, b) => a - b);
    for (const i of indexes) reduced.push(points[i]);
  }
  return reduced;
}

function throughTick(points, tick) {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (points[mid].tick <= tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export class WorldHistory {
  constructor(world, ticksPerSecond) {
    this.ticksPerSecond = ticksPerSecond;
    this.series = Object.fromEntries(metrics.map(({ id }) => [id, []]));
    this.deaths = new Map();
    this.recordedEvents = 0;
    this.revision = 0;
    this.tick = -1;
    this.compressedThrough = 0;
    this.record(world);
  }

  record(world, manual = false) {
    if (world.tick <= this.tick) return;
    this.tick = world.tick;
    const events = world.events;
    while (this.recordedEvents < (events?.length ?? 0)) {
      const event = events[this.recordedEvents++];
      if (event.type !== "death") continue;
      const previous = this.deaths.get(event.cause);
      if (previous) previous.push(event);
      else this.deaths.set(event.cause, [event]);
    }
    for (const metric of metrics) {
      const points = this.series[metric.id];
      const value = metric.value(world);
      const last = points[points.length - 1];
      const periodic = metric.sampleEverySecond && (this.tick % this.ticksPerSecond === 0 || manual);
      if (last?.value === value && !periodic) continue;
      points.push({ tick: this.tick, value });
      this.revision++;
      if (points.length <= sampleLimit) continue;
      const middle = Math.floor(points.length / 2);
      this.compressedThrough = Math.max(this.compressedThrough, points[middle - 1].tick);
      this.series[metric.id] = [...summarize(points.slice(0, middle), 8), ...points.slice(middle)];
    }
  }

  at(id, tick) {
    const points = this.series[id];
    return points[Math.max(0, throughTick(points, tick) - 1)].value;
  }

  deathsAt(tick) {
    return Array.from(this.deaths, ([cause, events]) => [cause, throughTick(events, tick)])
      .filter(([, count]) => count > 0);
  }
}

const height = 146;
const left = 38, right = 16, top = 8, bottom = 24;

function formatTime(tick, rate) {
  const seconds = Math.floor(tick / rate);
  const minutes = Math.floor(seconds / 60);
  return minutes + ":" + String(seconds % 60).padStart(2, "0");
}

function chart(svg, history, metric, width, end) {
  const points = history.series[metric.id];
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const peak = points.reduce((highest, point) => Math.max(highest, point.value), 0);
  const max = Math.max(2, 2 * Math.ceil(peak / 2));
  const x = (tick) => left + tick * plotWidth / end;
  const y = (value) => top + (1 - value / max) * plotHeight;
  const rounded = (v) => v.toFixed(2);
  const drawn = points.length > chartLimit
    ? summarize(points, Math.ceil(4 * points.length / chartLimit))
    : points;
  let line = `M${rounded(x(drawn[0].tick))} ${rounded(y(drawn[0].value))}`;
  for (const point of drawn.slice(1)) line += `H${rounded(x(point.tick))}V${rounded(y(point.value))}`;
  const final = drawn[drawn.length - 1];
  const finalY = y(final.value);
  const rate = history.ticksPerSecond;
  const middle = Math.round(end / (2 * rate)) * rate;
  const timeTicks = [0, middle, end];
  const grid = [0, max / 2, max].map((value) => `
    <line x1="${left}" y1="${y(value)}" x2="${width - right}" y2="${y(value)}"/>
    <text x="${left - 6}" y="${y(value) + 4}" text-anchor="end">${value}</text>`).join("");
  const axis = timeTicks.map((tick) => `
    <text x="${x(tick)}" y="${height - 6}" text-anchor="${tick === 0 ? "start" : tick === end ? "end" : "middle"}">${formatTime(tick, history.ticksPerSecond)}</text>`).join("");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = `<g class="stats-grid">${grid}${axis}</g>
    <path class="stats-series" d="${line}"/>
    <line class="stats-extension stats-series" x1="${x(final.tick)}" x2="${x(history.tick)}" y1="${finalY}" y2="${finalY}"/>
    <circle class="stats-point" cx="${x(history.tick)}" cy="${finalY}" r="3"/>
    <line class="stats-cursor" x1="${left}" x2="${left}" y1="${top}" y2="${height - bottom}"/>`;
  return {
    width, plotWidth, end, cursor: svg.querySelector(".stats-cursor"),
    extension: svg.querySelector(".stats-extension"),
    point: svg.querySelector(".stats-point"),
  };
}

export class WorldStatsView {
  constructor(dialog, causeLabel) {
    this.dialog = dialog;
    this.causeLabel = causeLabel;
    this.range = dialog.querySelector("#stats-time");
    this.time = dialog.querySelector("#stats-time-value");
    this.compressed = dialog.querySelector("#stats-compressed");
    dialog.querySelector("#stats-charts").innerHTML = metrics.map((metric) => `
      <section class="stats-chart" data-metric="${metric.id}">
        <header><h3 id="stats-${metric.id}-label">${metric.label}</h3>
          <output id="stats-${metric.id}-value" aria-labelledby="stats-${metric.id}-label" aria-live="off"></output></header>
        ${metric.unit ? `<p>${metric.unit}</p>` : ""}
        <svg id="stats-${metric.id}-chart" role="img" aria-label="${metric.label} over simulated time"></svg>
      </section>`).join("") + `
      <section class="stats-chart" aria-labelledby="stats-deaths-label">
        <header><h3 id="stats-deaths-label">Causes of death</h3>
          <output id="stats-deaths-total" aria-label="Total deaths" aria-live="off"></output></header>
        <p>Deaths up to the selected time</p>
        <p id="stats-deaths-empty">No deaths recorded.</p>
        <ul class="stats-deaths" id="stats-deaths" role="list" hidden></ul>
      </section>`;
    this.deathTotal = dialog.querySelector("#stats-deaths-total");
    this.deathEmpty = dialog.querySelector("#stats-deaths-empty");
    this.deathList = dialog.querySelector("#stats-deaths");
    this.charts = metrics.map((metric) => ({
      metric,
      svg: dialog.querySelector(`#stats-${metric.id}-chart`),
      value: dialog.querySelector(`#stats-${metric.id}-value`),
    }));
    this.range.oninput = () => {
      this.focusTick = Number(this.range.value);
      this.renderFocus();
    };
    for (const entry of this.charts) {
      const point = (event) => {
        if (!entry.geometry) return;
        const box = entry.svg.getBoundingClientRect();
        const { width, plotWidth, end } = entry.geometry;
        const x = (event.clientX - box.left) * width / box.width;
        const tick = Math.round((x - left) / plotWidth * end);
        this.focusTick = Math.max(0, Math.min(this.history.tick, tick));
        this.renderFocus();
      };
      entry.svg.addEventListener("pointermove", (event) => {
        if (event.pointerType === "mouse") point(event);
      });
      entry.svg.addEventListener("click", point);
    }
    this.resize = new ResizeObserver(() => {
      if (this.dialog.open && this.history) this.update(this.history, true);
    });
    for (const { svg } of this.charts) this.resize.observe(svg);
  }

  update(history, force = false) {
    if (!this.dialog.open) return;
    const sameRun = this.history === history;
    if (!sameRun || this.focusTick === this.lastTick) this.focusTick = history.tick;
    this.history = history;
    this.lastTick = history.tick;
    const rate = history.ticksPerSecond;
    const end = Math.max(rate * 5, Math.ceil(history.tick / (rate * 5)) * rate * 5);
    if (force || !sameRun || this.end !== end || this.revision !== history.revision) {
      for (const entry of this.charts) {
        entry.geometry = chart(entry.svg, history, entry.metric, Math.max(170, entry.svg.clientWidth), end);
      }
      this.end = end;
      this.revision = history.revision;
    }
    for (const { geometry: { plotWidth, extension, point } } of this.charts) {
      const latest = left + history.tick * plotWidth / end;
      extension.setAttribute("x2", latest);
      point.setAttribute("cx", latest);
    }
    this.compressed.hidden = history.compressedThrough === 0;
    this.renderFocus();
  }

  renderFocus() {
    const tick = this.focusTick;
    const when = formatTime(tick, this.history.ticksPerSecond);
    this.range.max = this.history.tick;
    this.range.value = tick;
    this.time.value = `${when} · Step ${tick}`;
    const readings = [];
    for (const { metric, value, geometry: { cursor, plotWidth, end } } of this.charts) {
      const x = left + tick * plotWidth / end;
      cursor.setAttribute("x1", x);
      cursor.setAttribute("x2", x);
      value.value = metric.format(this.history.at(metric.id, tick));
      readings.push(`${metric.label}: ${value.value}`);
    }
    readings.push(this.renderDeaths(tick));
    this.range.setAttribute("aria-valuetext", [`${when}, step ${tick}`, ...readings].join(", "));
  }

  renderDeaths(tick) {
    const causes = this.history.deathsAt(tick)
      .map(([cause, count]) => [this.causeLabel(cause), count])
      .sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b));
    const total = causes.reduce((sum, [, count]) => sum + count, 0);
    const reading = [`Total deaths: ${total}`, ...causes.map(([label, count]) => `${label}: ${count}`)].join(", ");
    if (reading === this.deathReading) return reading;
    this.deathReading = reading;
    this.deathTotal.value = total;
    this.deathEmpty.hidden = total > 0;
    this.deathList.hidden = total === 0;
    const document = this.dialog.ownerDocument;
    this.deathList.replaceChildren(...causes.map(([label, count]) => {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = label;
      const value = document.createElement("span");
      value.textContent = count;
      const bar = document.createElement("span");
      bar.className = "stats-death-bar";
      bar.setAttribute("aria-hidden", "true");
      bar.style.width = `${100 * count / total}%`;
      row.append(name, value, bar);
      return row;
    }));
    return reading;
  }
}
