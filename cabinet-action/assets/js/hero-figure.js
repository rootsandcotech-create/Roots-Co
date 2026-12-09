// Genere par _outils/hero-figure.mjs (kit Anatomy inline). Script classique : fonctionne aussi en ouvrant les pages depuis le disque.
(() => {
const AZIMUTH = 45;
const ELEVATION = 30;
const SHADES = 4;
const RADIANS = Math.PI / 180;
const UNIT = Math.sqrt(1.6);
function cameraOf({ scale, azimuth = AZIMUTH, elevation = ELEVATION }) {
    const a = azimuth * RADIANS;
    const e = elevation * RADIANS;
    return { sinA: Math.sin(a), cosA: Math.cos(a), sinE: Math.sin(e), cosE: Math.cos(e), k: scale * UNIT };
}
function iso([x, y, z], projection) {
    const { origin } = projection;
    const { sinA, cosA, sinE, cosE, k } = cameraOf(projection);
    return [origin[0] + (x * sinA - y * cosA) * k, origin[1] + ((x * cosA + y * sinA) * sinE - z * cosE) * k];
}
function towardViewer(projection) {
    const { sinA, cosA } = cameraOf(projection);
    return [cosA, sinA];
}
function depthOf([x, y, z], projection) {
    const { sinA, cosA, sinE, cosE } = cameraOf(projection);
    return (x * cosA + y * sinA) * cosE + z * sinE;
}
const tenth = (value) => {
    const text = (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, "");
    return text === "-0" ? "0" : text;
};
function pathOf(points, closed = false) {
    if (!points.length)
        return "";
    return points.map(([x, y], at) => `${at ? "L" : "M"}${tenth(x)} ${tenth(y)}`).join("") + (closed ? "Z" : "");
}
const joinPaths = (paths) => paths.filter(Boolean).join("");
function roundedPlan({ x, y, w, d, r }, steps = 8) {
    const radius = Math.max(0, Math.min(r, w / 2, d / 2));
    const corners = [
        [x + w - radius, y + radius, -90],
        [x + w - radius, y + d - radius, 0],
        [x + radius, y + d - radius, 90],
        [x + radius, y + radius, 180],
    ];
    const out = [];
    for (const [cx, cy, start] of corners) {
        const count = radius > 0 ? steps : 0;
        for (let step = 0; step <= count; step++) {
            const angle = (start + (count ? (90 * step) / count : 45)) * RADIANS;
            out.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
        }
    }
    return out;
}
function signedArea(points) {
    let area = 0;
    for (let index = 0; index < points.length; index++) {
        const [ax, ay] = points[index];
        const [bx, by] = points[(index + 1) % points.length];
        area += ax * by - bx * ay;
    }
    return area / 2;
}
const oriented = (points) => (signedArea(points) < 0 ? [...points].reverse() : points);
function convexHull(points) {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (sorted.length < 3)
        return sorted;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const point of sorted) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0)
            lower.pop();
        lower.push(point);
    }
    const upper = [];
    for (let index = sorted.length - 1; index >= 0; index--) {
        const point = sorted[index];
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0)
            upper.pop();
        upper.push(point);
    }
    return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
function runsOf(flags, want) {
    const count = flags.length;
    const runs = [];
    const start = flags.findIndex((flag, index) => flag !== flags[(index + count - 1) % count]);
    if (start < 0)
        return flags[0] === want ? [Array.from({ length: count + 1 }, (_, index) => index % count)] : [];
    let run = null;
    for (let step = 0; step < count; step++) {
        const index = (start + step) % count;
        if (flags[index] === want) {
            if (!run)
                run = [index];
            run.push((index + 1) % count);
        }
        else if (run) {
            runs.push(run);
            run = null;
        }
    }
    if (run)
        runs.push(run);
    return runs;
}
function extrude(ring, z, height, projection, options = {}) {
    const convex = options.convex ?? true;
    const count = ring.length;
    const counter = signedArea(ring) > 0;
    const [vx, vy] = towardViewer(projection);
    const { sinA, cosA } = cameraOf(projection);
    const normals = ring.map(([ax, ay], index) => {
        const [bx, by] = ring[(index + 1) % count];
        const dx = bx - ax;
        const dy = by - ay;
        const length = Math.hypot(dx, dy) || 1;
        return (counter ? [dy / length, -dx / length] : [-dy / length, dx / length]);
    });
    const facing = normals.map(([nx, ny]) => nx * vx + ny * vy > 1e-9);
    const top = ring.map(([x, y]) => iso([x, y, z + height], projection));
    const bottom = ring.map(([x, y]) => iso([x, y, z], projection));
    const outline = [];
    const crease = [];
    for (const run of runsOf(facing, false))
        outline.push(pathOf(run.map((index) => top[index])));
    for (const run of runsOf(facing, true)) {
        crease.push(pathOf(run.map((index) => top[index])));
        if (height > 0)
            outline.push(pathOf(run.map((index) => bottom[index])));
    }
    if (height > 0) {
        for (let index = 0; index < count; index++) {
            if (facing[(index + count - 1) % count] !== facing[index])
                outline.push(pathOf([top[index], bottom[index]]));
        }
    }
    let fill;
    if (convex) {
        fill = pathOf(convexHull([...top, ...bottom]), true);
    }
    else {
        const parts = [pathOf(oriented(top), true), pathOf(oriented(bottom), true)];
        for (let index = 0; index < count; index++) {
            if (!facing[index])
                continue;
            const next = (index + 1) % count;
            parts.push(pathOf(oriented([top[index], top[next], bottom[next], bottom[index]]), true));
        }
        fill = parts.join("");
    }
    const buckets = Array.from({ length: SHADES }, () => []);
    if (height > 0) {
        const [lx, ly] = [-sinA, cosA];
        for (let index = 0; index < count; index++) {
            if (!facing[index])
                continue;
            const [nx, ny] = normals[index];
            const lit = (nx * lx + ny * ly + 1) / 2;
            const shade = Math.min(SHADES - 1, Math.max(0, Math.floor(lit * SHADES)));
            const next = (index + 1) % count;
            buckets[shade].push(pathOf(oriented([top[index], top[next], bottom[next], bottom[index]]), true));
        }
    }
    let bevel;
    if (options.bevel && options.bevel > 0) {
        const by = options.bevel;
        const inset = ring.map(([x, y], index) => {
            const [ax, ay] = normals[(index + count - 1) % count];
            const [bx, by2] = normals[index];
            const mx = ax + bx;
            const my = ay + by2;
            const length = Math.hypot(mx, my) || 1;
            return [x - (mx / length) * by, y - (my / length) * by];
        });
        const insetTop = inset.map(([x, y]) => iso([x, y, z + height], projection));
        bevel = runsOf(facing, true)
            .map((run) => pathOf([top[run[0]], ...run.slice(1, -1).map((index) => insetTop[index]), top[run[run.length - 1]]]))
            .join("");
    }
    return {
        fill,
        outline: outline.join(""),
        crease: crease.join(""),
        top: pathOf(oriented(top), true),
        shades: buckets.map((paths) => paths.join("")),
        bevel,
    };
}
const ringOf = (plan, steps = 8) => roundedPlan(plan, steps);
function slabOf(plan, z, height, projection, steps = 8, bevel = 0) {
    return extrude(ringOf(plan, steps), z, height, projection, { convex: true, bevel });
}
function circleRing(cx, cy, radius, steps = 40) {
    return Array.from({ length: steps }, (_, step) => {
        const angle = (step / steps) * Math.PI * 2;
        return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
    });
}
function cylinder(cx, cy, radius, z, height, projection, steps = 32, bevel = 0) {
    return extrude(circleRing(cx, cy, radius, steps), z, height, projection, { convex: true, bevel });
}
const insetPlan = ({ x, y, w, d, r }, by) => ({ x: x + by, y: y + by, w: w - by * 2, d: d - by * 2, r: Math.max(0, r - by) });
function onTop(points, z, projection, closed = false) {
    return pathOf(points.map(([x, y]) => iso([x, y, z], projection)), closed);
}
const planOutline = (plan, z, projection, steps = 8) => onTop(ringOf(plan, steps), z, projection, true);
const lineOnTop = (from, to, z, projection) => onTop([from, to], z, projection);
const segment = (from, to, projection) => pathOf([iso(from, projection), iso(to, projection)]);
const rise = (at, from, to, projection) => segment([at[0], at[1], from], [at[0], at[1], to], projection);
const ring = (cx, cy, radius, z, projection, steps = 40) => onTop(circleRing(cx, cy, radius, steps), z, projection, true);
const pointsAt = (points, projection) => points.map((point) => iso(point, projection));
function dotGrid(x, y, columns, rows, gap, z, projection) {
    const dots = [];
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++)
            dots.push(iso([x + column * gap, y + row * gap, z], projection));
    }
    return dots;
}
function corners({ x, y, w, d }, inset = 0) {
    return [
        [x + inset, y + inset],
        [x + w - inset, y + inset],
        [x + inset, y + d - inset],
        [x + w - inset, y + d - inset],
    ];
}
function boxCorners({ x, y, w, d }, z0, z1) {
    const out = [];
    for (const px of [x, x + w])
        for (const py of [y, y + d])
            for (const z of [z0, z1])
                out.push([px, py, z]);
    return out;
}
function knurl(cx, cy, radius, z0, z1, count, projection, inset = 0.4) {
    const [vx, vy] = towardViewer(projection);
    const lines = [];
    for (let index = 0; index < count; index++) {
        const angle = (index / count) * Math.PI * 2;
        const nx = Math.cos(angle);
        const ny = Math.sin(angle);
        if (nx * vx + ny * vy < 0.15)
            continue;
        lines.push(segment([cx + radius * nx, cy + radius * ny, z0 + inset], [cx + radius * nx, cy + radius * ny, z1 - inset], projection));
    }
    return lines.join("");
}
function sideArc(cx, cy, radius, z, projection, steps = 24) {
    const [vx, vy] = towardViewer(projection);
    const facing = Math.atan2(vy, vx);
    const points = [];
    for (let step = 0; step <= steps; step++) {
        const angle = facing - Math.PI / 2 + (step / steps) * Math.PI;
        points.push(iso([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), z], projection));
    }
    return pathOf(points);
}
function ringSeam(ring, z, projection) {
    const count = ring.length;
    const counter = signedArea(ring) > 0;
    const [vx, vy] = towardViewer(projection);
    const facing = ring.map(([ax, ay], index) => {
        const [bx, by] = ring[(index + 1) % count];
        const dx = bx - ax;
        const dy = by - ay;
        const [nx, ny] = counter ? [dy, -dx] : [-dy, dx];
        return nx * vx + ny * vy > 1e-9;
    });
    return runsOf(facing, true).map((run) => pathOf(run.map((index) => iso([ring[index][0], ring[index][1], z], projection)))).join("");
}
const sideSeam = (plan, z, projection, steps = 8) => ringSeam(ringOf(plan, steps), z, projection);
function sideRing(center, radius, axis, projection, steps = 20) {
    const [px, py, pz] = center;
    const points = [];
    for (let step = 0; step < steps; step++) {
        const angle = (step / steps) * Math.PI * 2;
        const u = radius * Math.cos(angle);
        const v = radius * Math.sin(angle);
        points.push(iso(axis === "x" ? [px, py + u, pz + v] : [px + u, py, pz + v], projection));
    }
    return pathOf(points, true);
}
function coil(from, to, center, radius, turns, axis, projection, perTurn = 16) {
    const count = Math.max(1, Math.round(turns * perTurn));
    const back = [];
    const front = [];
    let run = [];
    let near = null;
    for (let index = 0; index <= count; index++) {
        const share = index / count;
        const angle = share * turns * Math.PI * 2;
        const u = radius * Math.cos(angle);
        const v = radius * Math.sin(angle);
        const along = from + (to - from) * share;
        const point = axis === "x" ? [along, center[0] + u, center[1] + v] : [center[0] + u, along, center[1] + v];
        const normal = axis === "x" ? [0, Math.cos(angle), Math.sin(angle)] : [Math.cos(angle), 0, Math.sin(angle)];
        const facing = depthOf(normal, projection) > 0;
        const flat = iso(point, projection);
        if (near === null)
            near = facing;
        if (facing !== near) {
            run.push(flat);
            (near ? front : back).push(pathOf(run));
            run = [flat];
            near = facing;
            continue;
        }
        run.push(flat);
    }
    if (run.length > 1)
        (near ? front : back).push(pathOf(run));
    return { back: back.join(""), front: front.join("") };
}
function topTicks(from, to, step, every, edge, z, lengths, projection, axis = "x") {
    const minor = [];
    const major = [];
    const first = Math.ceil(from / step) * step;
    for (let at = first, index = Math.round(first / step); at <= to + 1e-9; at += step, index++) {
        const big = index % every === 0;
        const length = big ? lengths[1] : lengths[0];
        const a = axis === "x" ? [at, edge] : [edge, at];
        const b = axis === "x" ? [at, edge + length] : [edge + length, at];
        (big ? major : minor).push(lineOnTop(a, b, z, projection));
    }
    return { minor: minor.join(""), major: major.join("") };
}
function sideTicks(from, to, step, every, face, top, lengths, projection, axis = "x") {
    const minor = [];
    const major = [];
    const first = Math.ceil(from / step) * step;
    for (let at = first, index = Math.round(first / step); at <= to + 1e-9; at += step, index++) {
        const big = index % every === 0;
        const length = big ? lengths[1] : lengths[0];
        const a = axis === "x" ? [at, face, top] : [face, at, top];
        const b = axis === "x" ? [at, face, top - length] : [face, at, top - length];
        (big ? major : minor).push(segment(a, b, projection));
    }
    return { minor: minor.join(""), major: major.join("") };
}
function radialTicks(cx, cy, radius, count, every, z, lengths, projection, from = 0, span = Math.PI * 2) {
    const minor = [];
    const major = [];
    const closed = Math.abs(span - Math.PI * 2) < 1e-9;
    const steps = closed ? count : count + 1;
    for (let index = 0; index < steps; index++) {
        const angle = from + (index / count) * span;
        const big = index % every === 0;
        const inner = radius - (big ? lengths[1] : lengths[0]);
        const sx = Math.sin(angle);
        const sy = -Math.cos(angle);
        (big ? major : minor).push(lineOnTop([cx + sx * inner, cy + sy * inner], [cx + sx * radius, cy + sy * radius], z, projection));
    }
    return { minor: minor.join(""), major: major.join("") };
}
const haloOf = (plan, z, height, projection) => slabOf(plan, z, height, projection).fill;
function axisVector(projection, [dx, dy, dz]) {
    const origin = iso([0, 0, 0], projection);
    const moved = iso([dx, dy, dz], projection);
    return [moved[0] - origin[0], moved[1] - origin[1]];
}
const fine = (value) => Math.round(value * 100) / 100;
function translateAlong(projection, by) {
    const [x, y] = axisVector(projection, by);
    return `translate(${fine(x)} ${fine(y)})`;
}
const thousandth = (value) => Math.round(value * 1000) / 1000;
function axesAt(at, z, projection) {
    const origin = iso([at[0], at[1], z], projection);
    const along = (point) => {
        const [px, py] = iso(point, projection);
        return [px - origin[0], py - origin[1]];
    };
    return { origin, x: along([at[0] + 1, at[1], z]), y: along([at[0], at[1] + 1, z]), z: along([at[0], at[1], z + 1]) };
}
const matrixOf = (u, v, origin) => `matrix(${thousandth(u[0])} ${thousandth(u[1])} ${thousandth(v[0])} ${thousandth(v[1])} ${thousandth(origin[0])} ${thousandth(origin[1])})`;
function holdStill(element, [dx, dy]) {
    const text = dx || dy ? `translate(${-dx} ${-dy})` : "";
    element.querySelectorAll("[data-hold]").forEach((node) => (text ? node.setAttribute("transform", text) : node.removeAttribute("transform")));
}
function topMatrix(at, z, projection, along = "x") {
    const { origin, x, y } = axesAt(at, z, projection);
    return along === "x" ? matrixOf(x, y, origin) : matrixOf([-y[0], -y[1]], x, origin);
}
function sideMatrix(at, z, projection, face) {
    const { origin, x, y, z: up } = axesAt(at, z, projection);
    const down = [-up[0], -up[1]];
    return face === "left" ? matrixOf(x, down, origin) : matrixOf([-y[0], -y[1]], down, origin);
}
function screenRise(height, projection) {
    const { cosE, k } = cameraOf(projection);
    return height * cosE * k;
}
function fitProjection(points, width, height, { pad = 24, headroom = 0, azimuth = AZIMUTH, elevation = ELEVATION } = {}) {
    const unit = { origin: [0, 0], scale: 1, azimuth, elevation };
    const flat = points.map((point) => iso(point, unit));
    const xs = flat.map(([x]) => x);
    const ys = flat.map(([, y]) => y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const up = Math.min(...ys);
    const down = Math.max(...ys);
    const scale = Math.min((width - pad * 2) / (right - left), (height - pad * 2 - headroom) / (down - up));
    return {
        origin: [width / 2 - ((left + right) / 2) * scale, headroom + (height - headroom) / 2 - ((up + down) / 2) * scale],
        scale,
        azimuth,
        elevation,
    };
}
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attrs = (pairs) => Object.entries(pairs)
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([key, value]) => ` ${key}="${escape(String(value))}"`)
    .join("");
function solidSvg(paths, { tone = "hi", crease = "faint", halo = false, lit = false, flat = false, className, inner = "" } = {}) {
    const parts = [];
    if (halo)
        parts.push(`<path class="iso-halo" d="${paths.fill}"/>`);
    parts.push(`<path class="iso-fill" d="${paths.fill}"/>`);
    if (!flat) {
        paths.shades.forEach((d, shade) => {
            if (d)
                parts.push(`<path class="iso-shade" data-shade="${shade}" d="${d}"/>`);
        });
        parts.push(`<path class="iso-top" d="${paths.top}"/>`);
    }
    if (crease !== "none" && paths.crease)
        parts.push(`<path class="iso-line iso-crease" data-tone="${crease}" d="${paths.crease}"/>`);
    if (crease !== "none" && paths.bevel)
        parts.push(`<path class="iso-line iso-bevel" data-tone="${crease}" d="${paths.bevel}"/>`);
    if (inner)
        parts.push(inner);
    parts.push(`<path class="iso-line iso-edge" data-tone="${tone}" d="${paths.outline}"/>`);
    return `<g${attrs({ class: className ? `iso-solid ${className}` : "iso-solid", "data-lit": lit ? "" : undefined, "data-seamless": paths.seamless ? "" : undefined })}>${parts.join("")}</g>`;
}
function lineSvg(d, { tone = "lo", dotted = false, dashed = false, flow = false, className, free } = {}) {
    if (!d)
        return "";
    return `<path${attrs({
        class: className ? `iso-line ${className}` : "iso-line",
        "data-tone": tone,
        "data-free": free === true ? "" : free || undefined,
        "data-dotted": dotted ? "" : undefined,
        "data-dashed": dashed ? "" : undefined,
        "data-flow": flow ? "" : undefined,
        d,
    })}/>`;
}
function dotsSvg(points, { size = 0.5, tone = "mid", pulse = false } = {}) {
    const dots = points
        .map(([x, y, alpha], index) => `<circle cx="${tenth(x)}" cy="${tenth(y)}" r="${size}"${alpha !== undefined && alpha < 1 ? ` fill-opacity="${Math.max(0, alpha).toFixed(2)}"` : ""}${pulse ? ` data-pulse="" style="--pulse-at:${(index * 137) % 1600}ms"` : ""}/>`)
        .join("");
    return `<g class="iso-dots" data-tone="${tone}">${dots}</g>`;
}
function fadedSvg(list, style = {}) {
    const groups = new Map();
    for (const entry of list) {
        const [d, alpha] = Array.isArray(entry) ? entry : [entry.d, entry.alpha];
        if (!d || !(alpha > 0.02))
            continue;
        const level = Math.min(1, Math.round(alpha * 20) / 20);
        groups.set(level, (groups.get(level) ?? "") + d);
    }
    return [...groups].map(([alpha, d]) => (alpha >= 1 ? lineSvg(d, style) : `<g opacity="${alpha.toFixed(2)}">${lineSvg(d, style)}</g>`)).join("");
}
function fadeLineSvg(points, { fade = [0, 0], tone = "lo", className, stops = 6 } = {}) {
    if (points.length < 2)
        return "";
    const ease = (t) => t * t * (3 - 2 * t);
    const hashOf = (text) => {
        let hash = 2166136261;
        for (let index = 0; index < text.length; index++)
            hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
        return (hash >>> 0).toString(36);
    };
    const lengths = [0];
    for (let index = 1; index < points.length; index++)
        lengths.push(lengths[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
    const at = (length) => {
        let index = 1;
        while (index < points.length - 1 && lengths[index] < length)
            index++;
        const span = lengths[index] - lengths[index - 1] || 1;
        const t = Math.max(0, Math.min(1, (length - lengths[index - 1]) / span));
        return [points[index - 1][0] + (points[index][0] - points[index - 1][0]) * t, points[index - 1][1] + (points[index][1] - points[index - 1][1]) * t];
    };
    const pieceOf = (from, to) => [at(from), ...points.filter((_, index) => lengths[index] > from + 1e-6 && lengths[index] < to - 1e-6), at(to)];
    const total = lengths[lengths.length - 1];
    if (total < 1e-6)
        return "";
    let [start, end] = Array.isArray(fade) ? fade : [fade, fade];
    if (start + end > total) {
        const share = total / (start + end);
        start *= share;
        end *= share;
    }
    const paint = `var(--anatomy-${tone})`;
    const ramp = (piece, rising) => {
        const d = pathOf(piece);
        const [x1, y1] = piece[0];
        const [x2, y2] = piece[piece.length - 1];
        const id = `iso-fade-${hashOf(`${d}|${tone}|${rising}`)}`;
        const marks = Array.from({ length: stops + 1 }, (_, index) => {
            const t = index / stops;
            const alpha = ease(rising ? t : 1 - t);
            return `<stop offset="${t.toFixed(3)}" stop-opacity="${alpha.toFixed(3)}" style="stop-color:${paint}"/>`;
        }).join("");
        const gradient = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${tenth(x1)}" y1="${tenth(y1)}" x2="${tenth(x2)}" y2="${tenth(y2)}">${marks}</linearGradient>`;
        return `<defs>${gradient}</defs><path${attrs({ class: className ? `iso-line ${className}` : "iso-line", "data-tone": tone, "data-free": rising ? "start" : "end", d, style: `stroke:url(#${id})` })}/>`;
    };
    const parts = [];
    if (start > 0.05)
        parts.push(ramp(pieceOf(0, start), true));
    if (total - end - start > 0.05)
        parts.push(lineSvg(pathOf(pieceOf(start, total - end)), { tone, className }));
    if (end > 0.05)
        parts.push(ramp(pieceOf(total - end, total), false));
    return `<g class="iso-fade">${parts.join("")}</g>`;
}
function wireSvg(from, to, { via = [], tone = "lo", dotted = false, dashed = false, flow = false, ends = "both", size = 1.2 } = {}) {
    const d = pathOf([from, ...via, to]);
    const end = ([x, y]) => `<circle class="iso-wire-end" cx="${tenth(x)}" cy="${tenth(y)}" r="${size}"/>`;
    return `<g class="iso-wire" data-tone="${tone}">${lineSvg(d, { tone, dotted, dashed, flow })}${ends === "both" || ends === "from" ? end(from) : ""}${ends === "both" || ends === "to" ? end(to) : ""}</g>`;
}
function faceTextSvg(transform, text, { size = 3, tone = "mid", anchor = "start" } = {}) {
    return `<text class="iso-face-text" data-tone="${tone}" transform="${transform}" font-size="${size}" text-anchor="${anchor}">${escape(text)}</text>`;
}
function groupSvg(children, extra = {}) {
    return `<g${attrs(extra)}>${Array.isArray(children) ? children.join("") : children}</g>`;
}
function figureSvg({ width, height, label, body, standalone = false, className }) {
    const style = standalone ? `<style>${ISO_CSS}</style>` : "";
    return `<svg${attrs({
        xmlns: "http://www.w3.org/2000/svg",
        class: `iso-svg${standalone ? " iso" : ""}${className ? ` ${className}` : ""}`,
        "data-theme": standalone || undefined,
        viewBox: `0 0 ${width} ${height}`,
        role: "img",
        "aria-label": label,
    })}>${style}${Array.isArray(body) ? body.join("") : body}</svg>`;
}
function swatchSvg(mark) {
    if (mark === "raised" || mark === "flat" || mark === "lit") {
        const body = mark === "flat" ? "M2 6.5 8 3.5 14 6.5 8 9.5Z" : "M2 4.5 8 1.5 14 4.5 14 6 8 9 2 6Z";
        const crease = mark === "flat" ? "" : `<path class="iso-swatch-crease" d="M2 4.5 8 7.5 14 4.5"/>`;
        return `<svg class="iso-swatch" data-mark="${mark}" viewBox="0 0 16 10" aria-hidden="true"><path d="${body}"/>${crease}</svg>`;
    }
    return `<svg class="iso-swatch" data-mark="${mark}" viewBox="0 0 16 10" aria-hidden="true"><path d="M1.5 5h13"/></svg>`;
}
function plateHtml({ fig, title, hint, readout = "", keys = [], caption, body }) {
    const corner = (name, text, extra = "") => `<span class="iso-plate-corner" data-corner="${name}"${extra}>${escape(text)}</span>`;
    const legend = keys.length || caption
        ? `<figcaption class="iso-legend">${keys.length ? `<span class="iso-keys">${keys.map((key) => `<span class="iso-key">${swatchSvg(key.mark)}${escape(key.label)}</span>`).join("")}</span>` : ""}${caption ? `<span class="iso-caption">${escape(caption)}</span>` : ""}</figcaption>`
        : "";
    return `<figure class="iso-figure"><div class="iso-plate"><div class="iso-plate-corners" aria-hidden="true">${corner("fig", fig)}${title ? corner("title", title) : ""}${hint ? corner("hint", hint) : ""}${corner("readout", readout, " data-readout")}</div>${body}</div>${legend}</figure>`;
}
function pageHtml({ title, theme = "dark", body, script = "", width = 650 }) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><style>${ISO_CSS}${PAGE_CSS.replace("__WIDTH__", String(width))}</style></head><body class="iso" data-theme="${theme}"><main class="iso-page">${body}</main>${script ? `<script type="module">${script.replace(/<\/(script)/gi, "<\\/$1")}</script>` : ""}</body></html>`;
}
const PAGE_CSS = `
*{box-sizing:border-box}
html{color-scheme:dark}
body[data-theme="light"]{color-scheme:light}
body{margin:0;background:var(--anatomy-page);color:var(--anatomy-text);font:14px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.iso-page{width:min(__WIDTH__px,100% - 32px);margin:64px auto 96px}
`;
const ISO_CSS = `
.iso{
  --anatomy-page:#0b0b0b;--anatomy-card:#131313;--anatomy-text:#a3a3a3;--anatomy-strong:#e6e6e6;--anatomy-muted:#6e6e6e;
  --anatomy-paper:#131313;--anatomy-face:#1b1b1b;--anatomy-top:#1c1c1c;
  --anatomy-shade-0:#0f0f0f;--anatomy-shade-1:#121212;--anatomy-shade-2:#151515;--anatomy-shade-3:#181818;
  --anatomy-lit-top:#262626;--anatomy-lit-shade:#1d1d1d;
  --anatomy-hi:#d4d4d4;--anatomy-mid:#6a6a6a;--anatomy-lo:#3e3e3e;--anatomy-faint:#2a2a2a;--anatomy-lit:#ffffff;
  --anatomy-halo:#050505;--anatomy-halo-opacity:.9;--anatomy-dot:#e6e6e6;
  --anatomy-red:#ff6b6b;--anatomy-green:#6be0a0;--anatomy-blue:#6b9bff;
  --anatomy-weight:.6px;--anatomy-ease:cubic-bezier(.32,.72,0,1);
  --anatomy-mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
  --anatomy-lift:inset 0 1px 0 0 #ffffff0a,inset 0 0 0 1px #ffffff06,0 0 0 1px #00000026,0 1px 1px -.5px #00000014,0 3px 3px -1.5px #00000014,0 6px 6px -3px #00000014,0 12px 12px -6px #00000014;
}
.iso[data-theme="light"]{
  --anatomy-page:#f2f2ef;--anatomy-card:#fbfbfa;--anatomy-text:#57575a;--anatomy-strong:#18181a;--anatomy-muted:#8c8c90;
  --anatomy-paper:#fbfbfa;--anatomy-face:#ffffff;--anatomy-top:#ffffff;
  --anatomy-shade-0:#dcdcd9;--anatomy-shade-1:#e5e5e2;--anatomy-shade-2:#ededea;--anatomy-shade-3:#f4f4f1;
  --anatomy-lit-top:#ffffff;--anatomy-lit-shade:#eeeeeb;
  --anatomy-hi:#26262a;--anatomy-mid:#8a8a8f;--anatomy-lo:#b4b4b8;--anatomy-faint:#d4d4d6;--anatomy-lit:#000000;
  --anatomy-halo:#8a8a80;--anatomy-halo-opacity:.32;--anatomy-dot:#3a3a3e;
  --anatomy-red:#e5484d;--anatomy-green:#30a46c;--anatomy-blue:#3e63dd;
  --anatomy-lift:inset 0 1px 0 0 #ffffff,0 0 0 1px #0000000f,0 1px 1px -.5px #0000000a,0 3px 3px -1.5px #0000000a,0 6px 6px -3px #0000000a,0 12px 12px -6px #0000000a;
}
.iso-svg{display:block;width:100%;height:auto;overflow:visible}
.iso-svg path,.iso-svg circle{vector-effect:non-scaling-stroke}
.iso-fill{fill:var(--anatomy-paper);stroke:none}
.iso-solid[data-lit]>.iso-fill{fill:var(--anatomy-face)}
.iso-shade,.iso-top{stroke:none}
.iso-shade[data-shade="0"]{fill:var(--anatomy-shade-0)}
.iso-shade[data-shade="1"]{fill:var(--anatomy-shade-1)}
.iso-shade[data-shade="2"]{fill:var(--anatomy-shade-2)}
.iso-shade[data-shade="3"]{fill:var(--anatomy-shade-3)}
.iso-top{fill:var(--anatomy-top)}
.iso-solid[data-lit]>.iso-top{fill:var(--anatomy-lit-top)}
.iso-solid[data-lit]>.iso-shade{fill:var(--anatomy-lit-shade)}
.iso-solid[data-seamless]>.iso-shade,.iso-solid[data-seamless]>.iso-top{stroke-width:.4;stroke-linejoin:round}
.iso-solid[data-seamless]>.iso-shade[data-shade="0"]{stroke:var(--anatomy-shade-0)}
.iso-solid[data-seamless]>.iso-shade[data-shade="1"]{stroke:var(--anatomy-shade-1)}
.iso-solid[data-seamless]>.iso-shade[data-shade="2"]{stroke:var(--anatomy-shade-2)}
.iso-solid[data-seamless]>.iso-shade[data-shade="3"]{stroke:var(--anatomy-shade-3)}
.iso-solid[data-seamless]>.iso-top{stroke:var(--anatomy-top)}
.iso-solid[data-seamless][data-lit]>.iso-top{stroke:var(--anatomy-lit-top)}
.iso-solid[data-seamless][data-lit]>.iso-shade{stroke:var(--anatomy-lit-shade)}
.iso-solid[data-lit]>.iso-edge{stroke:var(--anatomy-lit)}
.iso-halo{fill:var(--anatomy-halo);stroke:none;filter:blur(9px);opacity:var(--anatomy-halo-opacity);transform:translateY(3px)}
.iso-line{fill:none;stroke:var(--anatomy-lo);stroke-width:var(--anatomy-weight);stroke-linecap:round;stroke-linejoin:round}
.iso-line[data-tone="hi"]{stroke:var(--anatomy-hi)}
.iso-line[data-tone="mid"]{stroke:var(--anatomy-mid)}
.iso-line[data-tone="lo"]{stroke:var(--anatomy-lo)}
.iso-line[data-tone="faint"]{stroke:var(--anatomy-faint)}
.iso-line[data-tone="lit"]{stroke:var(--anatomy-lit)}
.iso-line[data-tone="red"]{stroke:var(--anatomy-red)}
.iso-line[data-tone="green"]{stroke:var(--anatomy-green)}
.iso-line[data-tone="blue"]{stroke:var(--anatomy-blue)}
.iso-line[data-dotted]{stroke-dasharray:.01 3.5;stroke-width:1}
.iso-line[data-dashed]{stroke-dasharray:3 3}
.iso-line[data-flow]{stroke-dasharray:2 6}
.iso-wire-end{fill:var(--anatomy-paper);stroke:var(--anatomy-lo);stroke-width:var(--anatomy-weight)}
.iso-wire[data-tone="hi"] .iso-wire-end{stroke:var(--anatomy-hi)}
.iso-wire[data-tone="mid"] .iso-wire-end{stroke:var(--anatomy-mid)}
.iso-wire[data-tone="faint"] .iso-wire-end{stroke:var(--anatomy-faint)}
.iso-wire[data-tone="lit"] .iso-wire-end{stroke:var(--anatomy-lit)}
.iso-dots circle{fill:var(--anatomy-dot);stroke:none;opacity:.32}
.iso-dots[data-tone="hi"] circle{opacity:.85}
.iso-dots[data-tone="mid"] circle{opacity:.45}
.iso-dots[data-tone="lo"] circle{opacity:.22}
.iso-dots[data-tone="faint"] circle{opacity:.12}
.iso-face-text{fill:var(--anatomy-mid);font-family:var(--anatomy-mono);letter-spacing:.04em}
.iso-face-text[data-tone="hi"]{fill:var(--anatomy-hi)}
.iso-face-text[data-tone="lo"]{fill:var(--anatomy-lo)}
.iso-face-text[data-tone="faint"]{fill:var(--anatomy-faint)}
.tb-body{fill:var(--anatomy-shade-2);stroke:none}
.tb-shine{fill:var(--anatomy-top);stroke:none}
.tb-shade{fill:var(--anatomy-shade-0);stroke:none}
.tb-ring{fill:none;stroke:var(--anatomy-lo);stroke-width:.45;stroke-linecap:butt;stroke-linejoin:round}
.tb-ring[data-tone="mid"]{stroke:var(--anatomy-mid)}
.tb-ring[data-tone="faint"]{stroke:var(--anatomy-faint)}
.tb-ring[data-tone="hi"]{stroke:var(--anatomy-hi)}
@keyframes iso-flow{to{stroke-dashoffset:-32}}
@keyframes iso-pulse{0%,100%{opacity:.18}12%{opacity:1}40%{opacity:.18}}
.iso-line[data-flow]{animation:iso-flow 1600ms linear infinite}
.iso-dots circle[data-pulse]{animation:iso-pulse 1600ms steps(1,end) infinite;animation-delay:var(--pulse-at,0ms)}
.iso-figure{margin:32px 0 36px}
.iso-plate{position:relative;padding:52px 24px;border-radius:0;background:var(--anatomy-card);box-shadow:0 0 0 1px var(--anatomy-mid);--anatomy-paper:var(--anatomy-card)}
.iso-plate-corners{position:absolute;inset:18px 20px;pointer-events:none}
.iso-plate-corner{position:absolute;color:var(--anatomy-muted);font-family:var(--anatomy-mono);font-size:10.5px;line-height:1;letter-spacing:.04em;white-space:nowrap}
.iso-plate-corner[data-corner="fig"]{top:0;left:0;color:var(--anatomy-text)}
.iso-plate-corner[data-corner="title"]{top:0;right:0;text-transform:uppercase;letter-spacing:.1em}
.iso-plate-corner[data-corner="hint"]{bottom:0;left:0;text-transform:uppercase;letter-spacing:.1em}
.iso-plate-corner[data-corner="readout"]{right:0;bottom:0;color:var(--anatomy-text);font-variant-numeric:tabular-nums}
.iso-plate .iso-svg{margin:0 auto}
.iso-legend{display:grid;gap:8px;margin-top:12px;color:var(--anatomy-muted);font-size:13px;line-height:1.55}
.iso-keys{display:flex;flex-wrap:wrap;gap:6px 18px}
.iso-key{display:inline-flex;align-items:center;gap:7px}
.iso-swatch{width:16px;height:10px;flex:none;overflow:visible}
.iso-swatch path{fill:none;stroke:var(--anatomy-hi);stroke-width:1;vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}
.iso-swatch[data-mark="raised"] path,.iso-swatch[data-mark="flat"] path{stroke:var(--anatomy-mid)}
.iso-swatch[data-mark="lit"] path{stroke:var(--anatomy-lit)}
.iso-swatch[data-mark="dim"] path{stroke:var(--anatomy-lo)}
.iso-swatch[data-mark="dotted"] path{stroke-dasharray:.01 3;stroke-width:1.4}
.iso-swatch[data-mark="dashed"] path{stroke-dasharray:3 2.5}
.iso-swatch[data-mark="red"] path{stroke:var(--anatomy-red)}
.iso-swatch[data-mark="green"] path{stroke:var(--anatomy-green)}
.iso-swatch[data-mark="blue"] path{stroke:var(--anatomy-blue)}
.iso-swatch-crease{stroke:var(--anatomy-lo)!important}
@media (max-width:560px){.iso-plate{padding:48px 12px 70px}.iso-plate-corner[data-corner="hint"]{bottom:18px}}
@media (prefers-reduced-motion:reduce){.iso-line[data-flow],.iso-dots circle[data-pulse]{animation:none}}
`;


const P = {"origin":[389.58481998766473,356.1902264744367],"scale":1.4677900405532878,"azimuth":33,"elevation":30};
const SLIDE = 74;
const SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" class=\"iso-svg\" viewBox=\"0 0 720 560\" role=\"img\" aria-label=\"Un caisson lumineux d'aéroport posé sur deux pieds : une affiche glisse hors du cadre et découvre les tubes d'éclairage, puis revient s'illuminer.\"><path class=\"iso-halo\" d=\"M97.8 314.6L98.2 313.1L99 311.7L100.5 310.5L102.3 309.4L104.6 308.4L344.4 230.6L347 229.9L349.8 229.5L352.7 229.4L355.6 229.5L358.3 230L360.9 230.7L363.1 231.6L364.9 232.8L619.8 429L621.1 430.3L621.9 431.6L622.2 433.1L622.2 446L621.8 447.4L621 448.8L619.5 450.1L617.7 451.2L615.4 452.1L375.6 530L373 530.6L370.2 531L367.3 531.2L364.4 531L361.7 530.6L359.1 529.8L356.9 528.9L355.1 527.8L100.2 331.6L98.9 330.3L98.1 328.9L97.8 327.4Z\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M331.9 264.4L332.5 263L333.7 261.7L335.5 260.6L337.8 259.6L340.4 259L343.2 258.6L346.1 258.6L349 258.9L351.6 259.5L353.9 260.4L355.7 261.5L357 262.8L357.7 264.3L357.8 265.7L357.8 268.3L357.2 269.7L356 271L354.2 272.2L351.9 273.1L349.3 273.7L346.5 274.1L343.6 274.1L340.7 273.8L338.1 273.2L335.8 272.3L333.9 271.2L332.6 269.9L332 268.5L331.9 267Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M357.8 268.3L357.2 269.7L357.2 267.1L357.8 265.7ZM357.2 269.7L356 271L356 268.5L357.2 267.1ZM356 271L354.2 272.2L354.2 269.6L356 268.5ZM354.2 272.2L351.9 273.1L351.9 270.5L354.2 269.6Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M351.9 273.1L349.3 273.7L349.3 271.2L351.9 270.5ZM349.3 273.7L346.5 274.1L346.5 271.5L349.3 271.2ZM346.5 274.1L343.6 274.1L343.6 271.5L346.5 271.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M343.6 274.1L340.7 273.8L340.7 271.2L343.6 271.5ZM340.7 273.8L338.1 273.2L338.1 270.6L340.7 271.2Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M338.1 273.2L335.8 272.3L335.8 269.7L338.1 270.6ZM335.8 272.3L333.9 271.2L333.9 268.6L335.8 269.7ZM333.9 271.2L332.6 269.9L332.6 267.3L333.9 268.6ZM332.6 269.9L332 268.5L332 265.9L332.6 267.3ZM332 268.5L331.9 267L331.9 264.4L332 265.9Z\"/><path class=\"iso-top\" d=\"M351.9 270.5L349.3 271.2L346.5 271.5L343.6 271.5L340.7 271.2L338.1 270.6L335.8 269.7L333.9 268.6L332.6 267.3L332 265.9L331.9 264.4L332.5 263L333.7 261.7L335.5 260.6L337.8 259.6L340.4 259L343.2 258.6L346.1 258.6L349 258.9L351.6 259.5L353.9 260.4L355.7 261.5L357 262.8L357.7 264.3L357.8 265.7L357.2 267.1L356 268.5L354.2 269.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M357.8 265.7L357.2 267.1L356 268.5L354.2 269.6L351.9 270.5L349.3 271.2L346.5 271.5L343.6 271.5L340.7 271.2L338.1 270.6L335.8 269.7L333.9 268.6L332.6 267.3L332 265.9L331.9 264.4\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M331.9 264.4L332.5 263L333.7 261.7L335.5 260.6L337.8 259.6L340.4 259L343.2 258.6L346.1 258.6L349 258.9L351.6 259.5L353.9 260.4L355.7 261.5L357 262.8L357.7 264.3L357.8 265.7M357.8 268.3L357.2 269.7L356 271L354.2 272.2L351.9 273.1L349.3 273.7L346.5 274.1L343.6 274.1L340.7 273.8L338.1 273.2L335.8 272.3L333.9 271.2L332.6 269.9L332 268.5L331.9 267M331.9 264.4L331.9 267M357.8 265.7L357.8 268.3\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M334.9 259.1L335.3 258L336.3 257L337.6 256.1L339.4 255.4L341.4 254.9L343.6 254.6L345.8 254.6L348 254.9L350.1 255.3L351.8 256L353.3 256.9L354.3 257.9L354.8 259L354.8 260.1L354.8 265.6L354.4 266.7L353.4 267.7L352 268.6L350.3 269.3L348.3 269.8L346.1 270L343.9 270.1L341.7 269.8L339.6 269.4L337.9 268.7L336.4 267.8L335.4 266.8L334.9 265.7L334.9 264.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M354.8 265.6L354.4 266.7L354.4 261.2L354.8 260.1ZM354.4 266.7L353.4 267.7L353.4 262.2L354.4 261.2ZM353.4 267.7L352 268.6L352 263.1L353.4 262.2ZM352 268.6L350.3 269.3L350.3 263.8L352 263.1Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M350.3 269.3L348.3 269.8L348.3 264.3L350.3 263.8ZM348.3 269.8L346.1 270L346.1 264.6L348.3 264.3ZM346.1 270L343.9 270.1L343.9 264.6L346.1 264.6Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M343.9 270.1L341.7 269.8L341.7 264.4L343.9 264.6ZM341.7 269.8L339.6 269.4L339.6 263.9L341.7 264.4Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M339.6 269.4L337.9 268.7L337.9 263.2L339.6 263.9ZM337.9 268.7L336.4 267.8L336.4 262.3L337.9 263.2ZM336.4 267.8L335.4 266.8L335.4 261.3L336.4 262.3ZM335.4 266.8L334.9 265.7L334.9 260.2L335.4 261.3ZM334.9 265.7L334.9 264.6L334.9 259.1L334.9 260.2Z\"/><path class=\"iso-top\" d=\"M350.3 263.8L348.3 264.3L346.1 264.6L343.9 264.6L341.7 264.4L339.6 263.9L337.9 263.2L336.4 262.3L335.4 261.3L334.9 260.2L334.9 259.1L335.3 258L336.3 257L337.6 256.1L339.4 255.4L341.4 254.9L343.6 254.6L345.8 254.6L348 254.9L350.1 255.3L351.8 256L353.3 256.9L354.3 257.9L354.8 259L354.8 260.1L354.4 261.2L353.4 262.2L352 263.1Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M354.8 260.1L354.4 261.2L353.4 262.2L352 263.1L350.3 263.8L348.3 264.3L346.1 264.6L343.9 264.6L341.7 264.4L339.6 263.9L337.9 263.2L336.4 262.3L335.4 261.3L334.9 260.2L334.9 259.1\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M334.9 259.1L335.3 258L336.3 257L337.6 256.1L339.4 255.4L341.4 254.9L343.6 254.6L345.8 254.6L348 254.9L350.1 255.3L351.8 256L353.3 256.9L354.3 257.9L354.8 259L354.8 260.1M354.8 265.6L354.4 266.7L353.4 267.7L352 268.6L350.3 269.3L348.3 269.8L346.1 270L343.9 270.1L341.7 269.8L339.6 269.4L337.9 268.7L336.4 267.8L335.4 266.8L334.9 265.7L334.9 264.6M334.9 259.1L334.9 264.6M354.8 260.1L354.8 265.6\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M135.7 328.2L136.3 326.7L137.5 325.4L139.3 324.3L141.6 323.3L144.2 322.7L147 322.3L149.9 322.3L152.8 322.6L155.4 323.2L157.7 324.1L159.5 325.2L160.9 326.5L161.5 328L161.6 329.4L161.6 332L161 333.4L159.8 334.7L158 335.9L155.7 336.8L153.1 337.5L150.3 337.8L147.4 337.8L144.5 337.5L141.9 336.9L139.6 336L137.8 334.9L136.4 333.6L135.8 332.2L135.7 330.7Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M161.6 332L161 333.4L161 330.8L161.6 329.4ZM161 333.4L159.8 334.7L159.8 332.2L161 330.8ZM159.8 334.7L158 335.9L158 333.3L159.8 332.2ZM158 335.9L155.7 336.8L155.7 334.2L158 333.3Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M155.7 336.8L153.1 337.5L153.1 334.9L155.7 334.2ZM153.1 337.5L150.3 337.8L150.3 335.2L153.1 334.9ZM150.3 337.8L147.4 337.8L147.4 335.2L150.3 335.2Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M147.4 337.8L144.5 337.5L144.5 334.9L147.4 335.2ZM144.5 337.5L141.9 336.9L141.9 334.3L144.5 334.9Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M141.9 336.9L139.6 336L139.6 333.4L141.9 334.3ZM139.6 336L137.8 334.9L137.8 332.3L139.6 333.4ZM137.8 334.9L136.4 333.6L136.4 331L137.8 332.3ZM136.4 333.6L135.8 332.2L135.8 329.6L136.4 331ZM135.8 332.2L135.7 330.7L135.7 328.2L135.8 329.6Z\"/><path class=\"iso-top\" d=\"M155.7 334.2L153.1 334.9L150.3 335.2L147.4 335.2L144.5 334.9L141.9 334.3L139.6 333.4L137.8 332.3L136.4 331L135.8 329.6L135.7 328.2L136.3 326.7L137.5 325.4L139.3 324.3L141.6 323.3L144.2 322.7L147 322.3L149.9 322.3L152.8 322.6L155.4 323.2L157.7 324.1L159.5 325.2L160.9 326.5L161.5 328L161.6 329.4L161 330.8L159.8 332.2L158 333.3Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M161.6 329.4L161 330.8L159.8 332.2L158 333.3L155.7 334.2L153.1 334.9L150.3 335.2L147.4 335.2L144.5 334.9L141.9 334.3L139.6 333.4L137.8 332.3L136.4 331L135.8 329.6L135.7 328.2\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M135.7 328.2L136.3 326.7L137.5 325.4L139.3 324.3L141.6 323.3L144.2 322.7L147 322.3L149.9 322.3L152.8 322.6L155.4 323.2L157.7 324.1L159.5 325.2L160.9 326.5L161.5 328L161.6 329.4M161.6 332L161 333.4L159.8 334.7L158 335.9L155.7 336.8L153.1 337.5L150.3 337.8L147.4 337.8L144.5 337.5L141.9 336.9L139.6 336L137.8 334.9L136.4 333.6L135.8 332.2L135.7 330.7M135.7 328.2L135.7 330.7M161.6 329.4L161.6 332\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M138.7 322.8L139.1 321.7L140.1 320.7L141.5 319.8L143.2 319.1L145.2 318.6L147.4 318.3L149.6 318.3L151.8 318.6L153.9 319L155.6 319.7L157.1 320.6L158.1 321.6L158.6 322.7L158.6 323.8L158.6 329.3L158.2 330.4L157.2 331.4L155.8 332.3L154.1 333L152.1 333.5L149.9 333.8L147.7 333.8L145.5 333.5L143.4 333.1L141.7 332.4L140.2 331.5L139.2 330.5L138.7 329.4L138.7 328.3Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M158.6 329.3L158.2 330.4L158.2 324.9L158.6 323.8ZM158.2 330.4L157.2 331.4L157.2 325.9L158.2 324.9ZM157.2 331.4L155.8 332.3L155.8 326.8L157.2 325.9ZM155.8 332.3L154.1 333L154.1 327.5L155.8 326.8Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M154.1 333L152.1 333.5L152.1 328L154.1 327.5ZM152.1 333.5L149.9 333.8L149.9 328.3L152.1 328ZM149.9 333.8L147.7 333.8L147.7 328.3L149.9 328.3Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M147.7 333.8L145.5 333.5L145.5 328.1L147.7 328.3ZM145.5 333.5L143.4 333.1L143.4 327.6L145.5 328.1Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M143.4 333.1L141.7 332.4L141.7 326.9L143.4 327.6ZM141.7 332.4L140.2 331.5L140.2 326L141.7 326.9ZM140.2 331.5L139.2 330.5L139.2 325L140.2 326ZM139.2 330.5L138.7 329.4L138.7 324L139.2 325ZM138.7 329.4L138.7 328.3L138.7 322.8L138.7 324Z\"/><path class=\"iso-top\" d=\"M154.1 327.5L152.1 328L149.9 328.3L147.7 328.3L145.5 328.1L143.4 327.6L141.7 326.9L140.2 326L139.2 325L138.7 324L138.7 322.8L139.1 321.7L140.1 320.7L141.5 319.8L143.2 319.1L145.2 318.6L147.4 318.3L149.6 318.3L151.8 318.6L153.9 319L155.6 319.7L157.1 320.6L158.1 321.6L158.6 322.7L158.6 323.8L158.2 324.9L157.2 325.9L155.8 326.8Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M158.6 323.8L158.2 324.9L157.2 325.9L155.8 326.8L154.1 327.5L152.1 328L149.9 328.3L147.7 328.3L145.5 328.1L143.4 327.6L141.7 326.9L140.2 326L139.2 325L138.7 324L138.7 322.8\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M138.7 322.8L139.1 321.7L140.1 320.7L141.5 319.8L143.2 319.1L145.2 318.6L147.4 318.3L149.6 318.3L151.8 318.6L153.9 319L155.6 319.7L157.1 320.6L158.1 321.6L158.6 322.7L158.6 323.8M158.6 329.3L158.2 330.4L157.2 331.4L155.8 332.3L154.1 333L152.1 333.5L149.9 333.8L147.7 333.8L145.5 333.5L143.4 333.1L141.7 332.4L140.2 331.5L139.2 330.5L138.7 329.4L138.7 328.3M138.7 322.8L138.7 328.3M158.6 323.8L158.6 329.3\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M558.4 438.8L559 437.4L560.2 436.1L562 434.9L564.3 434L566.9 433.4L569.7 433L572.6 433L575.5 433.3L578.1 433.9L580.4 434.8L582.2 435.9L583.6 437.2L584.2 438.6L584.3 440.1L584.3 442.7L583.7 444.1L582.5 445.4L580.7 446.6L578.4 447.5L575.8 448.1L573 448.5L570.1 448.5L567.2 448.2L564.6 447.6L562.3 446.7L560.5 445.6L559.1 444.3L558.5 442.9L558.4 441.4Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M584.3 442.7L583.7 444.1L583.7 441.5L584.3 440.1ZM583.7 444.1L582.5 445.4L582.5 442.8L583.7 441.5ZM582.5 445.4L580.7 446.6L580.7 444L582.5 442.8ZM580.7 446.6L578.4 447.5L578.4 444.9L580.7 444Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M578.4 447.5L575.8 448.1L575.8 445.6L578.4 444.9ZM575.8 448.1L573 448.5L573 445.9L575.8 445.6ZM573 448.5L570.1 448.5L570.1 445.9L573 445.9Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M570.1 448.5L567.2 448.2L567.2 445.6L570.1 445.9ZM567.2 448.2L564.6 447.6L564.6 445L567.2 445.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M564.6 447.6L562.3 446.7L562.3 444.1L564.6 445ZM562.3 446.7L560.5 445.6L560.5 443L562.3 444.1ZM560.5 445.6L559.1 444.3L559.1 441.7L560.5 443ZM559.1 444.3L558.5 442.9L558.5 440.3L559.1 441.7ZM558.5 442.9L558.4 441.4L558.4 438.8L558.5 440.3Z\"/><path class=\"iso-top\" d=\"M578.4 444.9L575.8 445.6L573 445.9L570.1 445.9L567.2 445.6L564.6 445L562.3 444.1L560.5 443L559.1 441.7L558.5 440.3L558.4 438.8L559 437.4L560.2 436.1L562 434.9L564.3 434L566.9 433.4L569.7 433L572.6 433L575.5 433.3L578.1 433.9L580.4 434.8L582.2 435.9L583.6 437.2L584.2 438.6L584.3 440.1L583.7 441.5L582.5 442.8L580.7 444Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M584.3 440.1L583.7 441.5L582.5 442.8L580.7 444L578.4 444.9L575.8 445.6L573 445.9L570.1 445.9L567.2 445.6L564.6 445L562.3 444.1L560.5 443L559.1 441.7L558.5 440.3L558.4 438.8\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M558.4 438.8L559 437.4L560.2 436.1L562 434.9L564.3 434L566.9 433.4L569.7 433L572.6 433L575.5 433.3L578.1 433.9L580.4 434.8L582.2 435.9L583.6 437.2L584.2 438.6L584.3 440.1M584.3 442.7L583.7 444.1L582.5 445.4L580.7 446.6L578.4 447.5L575.8 448.1L573 448.5L570.1 448.5L567.2 448.2L564.6 447.6L562.3 446.7L560.5 445.6L559.1 444.3L558.5 442.9L558.4 441.4M558.4 438.8L558.4 441.4M584.3 440.1L584.3 442.7\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M561.4 433.5L561.8 432.4L562.8 431.4L564.2 430.5L565.9 429.8L567.9 429.3L570.1 429L572.3 429L574.5 429.2L576.6 429.7L578.3 430.4L579.8 431.3L580.8 432.3L581.3 433.4L581.3 434.5L581.3 440L580.9 441.1L579.9 442.1L578.5 443L576.8 443.7L574.8 444.2L572.6 444.4L570.4 444.5L568.2 444.2L566.1 443.8L564.4 443.1L562.9 442.2L561.9 441.2L561.4 440.1L561.4 439Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M581.3 440L580.9 441.1L580.9 435.6L581.3 434.5ZM580.9 441.1L579.9 442.1L579.9 436.6L580.9 435.6ZM579.9 442.1L578.5 443L578.5 437.5L579.9 436.6ZM578.5 443L576.8 443.7L576.8 438.2L578.5 437.5Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M576.8 443.7L574.8 444.2L574.8 438.7L576.8 438.2ZM574.8 444.2L572.6 444.4L572.6 439L574.8 438.7ZM572.6 444.4L570.4 444.5L570.4 439L572.6 439Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M570.4 444.5L568.2 444.2L568.2 438.8L570.4 439ZM568.2 444.2L566.1 443.8L566.1 438.3L568.2 438.8Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M566.1 443.8L564.4 443.1L564.4 437.6L566.1 438.3ZM564.4 443.1L562.9 442.2L562.9 436.7L564.4 437.6ZM562.9 442.2L561.9 441.2L561.9 435.7L562.9 436.7ZM561.9 441.2L561.4 440.1L561.4 434.6L561.9 435.7ZM561.4 440.1L561.4 439L561.4 433.5L561.4 434.6Z\"/><path class=\"iso-top\" d=\"M576.8 438.2L574.8 438.7L572.6 439L570.4 439L568.2 438.8L566.1 438.3L564.4 437.6L562.9 436.7L561.9 435.7L561.4 434.6L561.4 433.5L561.8 432.4L562.8 431.4L564.2 430.5L565.9 429.8L567.9 429.3L570.1 429L572.3 429L574.5 429.2L576.6 429.7L578.3 430.4L579.8 431.3L580.8 432.3L581.3 433.4L581.3 434.5L580.9 435.6L579.9 436.6L578.5 437.5Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M581.3 434.5L580.9 435.6L579.9 436.6L578.5 437.5L576.8 438.2L574.8 438.7L572.6 439L570.4 439L568.2 438.8L566.1 438.3L564.4 437.6L562.9 436.7L561.9 435.7L561.4 434.6L561.4 433.5\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M561.4 433.5L561.8 432.4L562.8 431.4L564.2 430.5L565.9 429.8L567.9 429.3L570.1 429L572.3 429L574.5 429.2L576.6 429.7L578.3 430.4L579.8 431.3L580.8 432.3L581.3 433.4L581.3 434.5M581.3 440L580.9 441.1L579.9 442.1L578.5 443L576.8 443.7L574.8 444.2L572.6 444.4L570.4 444.5L568.2 444.2L566.1 443.8L564.4 443.1L562.9 442.2L561.9 441.2L561.4 440.1L561.4 439M561.4 433.5L561.4 439M581.3 434.5L581.3 440\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M362.2 502.5L362.8 501.1L364 499.8L365.8 498.7L368.1 497.7L370.7 497.1L373.5 496.7L376.4 496.7L379.3 497L381.9 497.6L384.2 498.5L386.1 499.6L387.4 500.9L388 502.4L388.1 503.8L388.1 506.4L387.5 507.8L386.3 509.1L384.5 510.3L382.2 511.2L379.6 511.8L376.8 512.2L373.9 512.2L371 511.9L368.4 511.3L366.1 510.4L364.3 509.3L363 508L362.3 506.6L362.2 505.1Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M388.1 506.4L387.5 507.8L387.5 505.2L388.1 503.8ZM387.5 507.8L386.3 509.1L386.3 506.6L387.5 505.2ZM386.3 509.1L384.5 510.3L384.5 507.7L386.3 506.6ZM384.5 510.3L382.2 511.2L382.2 508.6L384.5 507.7Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M382.2 511.2L379.6 511.8L379.6 509.3L382.2 508.6ZM379.6 511.8L376.8 512.2L376.8 509.6L379.6 509.3ZM376.8 512.2L373.9 512.2L373.9 509.6L376.8 509.6Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M373.9 512.2L371 511.9L371 509.3L373.9 509.6ZM371 511.9L368.4 511.3L368.4 508.7L371 509.3Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M368.4 511.3L366.1 510.4L366.1 507.8L368.4 508.7ZM366.1 510.4L364.3 509.3L364.3 506.7L366.1 507.8ZM364.3 509.3L363 508L363 505.4L364.3 506.7ZM363 508L362.3 506.6L362.3 504L363 505.4ZM362.3 506.6L362.2 505.1L362.2 502.5L362.3 504Z\"/><path class=\"iso-top\" d=\"M382.2 508.6L379.6 509.3L376.8 509.6L373.9 509.6L371 509.3L368.4 508.7L366.1 507.8L364.3 506.7L363 505.4L362.3 504L362.2 502.5L362.8 501.1L364 499.8L365.8 498.7L368.1 497.7L370.7 497.1L373.5 496.7L376.4 496.7L379.3 497L381.9 497.6L384.2 498.5L386.1 499.6L387.4 500.9L388 502.4L388.1 503.8L387.5 505.2L386.3 506.6L384.5 507.7Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M388.1 503.8L387.5 505.2L386.3 506.6L384.5 507.7L382.2 508.6L379.6 509.3L376.8 509.6L373.9 509.6L371 509.3L368.4 508.7L366.1 507.8L364.3 506.7L363 505.4L362.3 504L362.2 502.5\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M362.2 502.5L362.8 501.1L364 499.8L365.8 498.7L368.1 497.7L370.7 497.1L373.5 496.7L376.4 496.7L379.3 497L381.9 497.6L384.2 498.5L386.1 499.6L387.4 500.9L388 502.4L388.1 503.8M388.1 506.4L387.5 507.8L386.3 509.1L384.5 510.3L382.2 511.2L379.6 511.8L376.8 512.2L373.9 512.2L371 511.9L368.4 511.3L366.1 510.4L364.3 509.3L363 508L362.3 506.6L362.2 505.1M362.2 502.5L362.2 505.1M388.1 503.8L388.1 506.4\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M365.2 497.2L365.6 496.1L366.6 495.1L368 494.2L369.7 493.5L371.7 493L373.9 492.7L376.1 492.7L378.3 493L380.4 493.4L382.1 494.1L383.6 495L384.6 496L385.1 497.1L385.1 498.2L385.1 503.7L384.7 504.8L383.7 505.8L382.4 506.7L380.6 507.4L378.6 507.9L376.4 508.1L374.2 508.2L372 507.9L369.9 507.5L368.2 506.8L366.7 505.9L365.7 504.9L365.2 503.8L365.2 502.7Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M385.1 503.7L384.7 504.8L384.7 499.3L385.1 498.2ZM384.7 504.8L383.7 505.8L383.7 500.3L384.7 499.3ZM383.7 505.8L382.4 506.7L382.4 501.2L383.7 500.3ZM382.4 506.7L380.6 507.4L380.6 501.9L382.4 501.2Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M380.6 507.4L378.6 507.9L378.6 502.4L380.6 501.9ZM378.6 507.9L376.4 508.1L376.4 502.7L378.6 502.4ZM376.4 508.1L374.2 508.2L374.2 502.7L376.4 502.7Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M374.2 508.2L372 507.9L372 502.5L374.2 502.7ZM372 507.9L369.9 507.5L369.9 502L372 502.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M369.9 507.5L368.2 506.8L368.2 501.3L369.9 502ZM368.2 506.8L366.7 505.9L366.7 500.4L368.2 501.3ZM366.7 505.9L365.7 504.9L365.7 499.4L366.7 500.4ZM365.7 504.9L365.2 503.8L365.2 498.3L365.7 499.4ZM365.2 503.8L365.2 502.7L365.2 497.2L365.2 498.3Z\"/><path class=\"iso-top\" d=\"M380.6 501.9L378.6 502.4L376.4 502.7L374.2 502.7L372 502.5L369.9 502L368.2 501.3L366.7 500.4L365.7 499.4L365.2 498.3L365.2 497.2L365.6 496.1L366.6 495.1L368 494.2L369.7 493.5L371.7 493L373.9 492.7L376.1 492.7L378.3 493L380.4 493.4L382.1 494.1L383.6 495L384.6 496L385.1 497.1L385.1 498.2L384.7 499.3L383.7 500.3L382.4 501.2Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M385.1 498.2L384.7 499.3L383.7 500.3L382.4 501.2L380.6 501.9L378.6 502.4L376.4 502.7L374.2 502.7L372 502.5L369.9 502L368.2 501.3L366.7 500.4L365.7 499.4L365.2 498.3L365.2 497.2\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M365.2 497.2L365.6 496.1L366.6 495.1L368 494.2L369.7 493.5L371.7 493L373.9 492.7L376.1 492.7L378.3 493L380.4 493.4L382.1 494.1L383.6 495L384.6 496L385.1 497.1L385.1 498.2M385.1 503.7L384.7 504.8L383.7 505.8L382.4 506.7L380.6 507.4L378.6 507.9L376.4 508.1L374.2 508.2L372 507.9L369.9 507.5L368.2 506.8L366.7 505.9L365.7 504.9L365.2 503.8L365.2 502.7M365.2 497.2L365.2 502.7M385.1 498.2L385.1 503.7\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M97.8 306.5L98.2 305.1L99 303.7L100.5 302.4L102.3 301.3L104.6 300.4L344.4 222.5L347 221.9L349.8 221.5L352.7 221.3L355.6 221.5L358.3 221.9L360.9 222.6L363.1 223.6L364.9 224.7L619.8 420.9L621.1 422.2L621.9 423.6L622.2 425.1L622.2 437.9L621.8 439.4L621 440.8L619.5 442L617.7 443.1L615.4 444.1L375.6 521.9L373 522.6L370.2 523L367.3 523.1L364.4 523L361.7 522.5L359.1 521.8L356.9 520.9L355.1 519.7L100.2 323.5L98.9 322.2L98.1 320.8L97.8 319.4Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M622.2 437.9L621.8 439.4L621.8 426.5L622.2 425.1ZM621.8 439.4L621 440.8L621 427.9L621.8 426.5ZM621 440.8L619.5 442L619.5 429.2L621 427.9ZM619.5 442L617.7 443.1L617.7 430.3L619.5 429.2ZM617.7 443.1L615.4 444.1L615.4 431.2L617.7 430.3ZM615.4 444.1L375.6 521.9L375.6 509.1L615.4 431.2Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M375.6 521.9L373 522.6L373 509.7L375.6 509.1ZM373 522.6L370.2 523L370.2 510.1L373 509.7ZM370.2 523L367.3 523.1L367.3 510.3L370.2 510.1Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M367.3 523.1L364.4 523L364.4 510.1L367.3 510.3ZM364.4 523L361.7 522.5L361.7 509.6L364.4 510.1ZM361.7 522.5L359.1 521.8L359.1 508.9L361.7 509.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M359.1 521.8L356.9 520.9L356.9 508L359.1 508.9ZM356.9 520.9L355.1 519.7L355.1 506.9L356.9 508ZM355.1 519.7L100.2 323.5L100.2 310.7L355.1 506.9ZM100.2 323.5L98.9 322.2L98.9 309.4L100.2 310.7ZM98.9 322.2L98.1 320.8L98.1 308L98.9 309.4ZM98.1 320.8L97.8 319.4L97.8 306.5L98.1 308Z\"/><path class=\"iso-top\" d=\"M619.8 420.9L621.1 422.2L621.9 423.6L622.2 425.1L621.8 426.5L621 427.9L619.5 429.2L617.7 430.3L615.4 431.2L375.6 509.1L373 509.7L370.2 510.1L367.3 510.3L364.4 510.1L361.7 509.6L359.1 508.9L356.9 508L355.1 506.9L100.2 310.7L98.9 309.4L98.1 308L97.8 306.5L98.2 305.1L99 303.7L100.5 302.4L102.3 301.3L104.6 300.4L344.4 222.5L347 221.9L349.8 221.5L352.7 221.3L355.6 221.5L358.3 221.9L360.9 222.6L363.1 223.6L364.9 224.7Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M622.2 425.1L621.8 426.5L621 427.9L619.5 429.2L617.7 430.3L615.4 431.2L375.6 509.1L373 509.7L370.2 510.1L367.3 510.3L364.4 510.1L361.7 509.6L359.1 508.9L356.9 508L355.1 506.9L100.2 310.7L98.9 309.4L98.1 308L97.8 306.5\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M622.2 425.1L618.9 426.2L618.2 427.3L617.1 428.3L615.6 429.2L613.7 430L374.1 507.8L371.9 508.3L369.7 508.7L367.4 508.8L365 508.6L362.8 508.3L360.8 507.7L359 507L357.5 506L102.8 309.9L101.7 308.8L101 307.7L97.8 306.5\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M97.8 306.5L98.2 305.1L99 303.7L100.5 302.4L102.3 301.3L104.6 300.4L344.4 222.5L347 221.9L349.8 221.5L352.7 221.3L355.6 221.5L358.3 221.9L360.9 222.6L363.1 223.6L364.9 224.7L619.8 420.9L621.1 422.2L621.9 423.6L622.2 425.1M622.2 437.9L621.8 439.4L621 440.8L619.5 442L617.7 443.1L615.4 444.1L375.6 521.9L373 522.6L370.2 523L367.3 523.1L364.4 523L361.7 522.5L359.1 521.8L356.9 520.9L355.1 519.7L100.2 323.5L98.9 322.2L98.1 320.8L97.8 319.4M622.2 425.1L622.2 437.9M97.8 306.5L97.8 319.4\"/></g><path class=\"iso-line\" data-tone=\"lo\" d=\"M612 423.4L612.5 423.9L612.8 424.5L612.9 425L612.8 425.5L612.4 426.1L611.9 426.5L611.2 427L610.3 427.3L370.5 505.2L369.6 505.4L368.5 505.6L367.4 505.6L366.4 505.5L365.3 505.4L364.4 505.1L363.5 504.8L362.8 504.3L108 308.1L107.5 307.7L107.2 307.1L107.1 306.6L107.2 306.1L107.6 305.5L108.1 305.1L108.8 304.6L109.7 304.3L349.5 226.4L350.4 226.2L351.5 226L352.6 226L353.6 226L354.7 226.2L355.6 226.5L356.5 226.8L357.2 227.3Z\"/><path class=\"iso-line\" data-tone=\"lo\" d=\"M353.6 233L352.1 233.3L350.5 233.3L349.1 233L348 232.4L347.4 231.7L347.4 230.9L348 230.2L349.2 229.6L350.7 229.3L352.2 229.3L353.7 229.7L354.8 230.2L355.4 231L355.4 231.8L354.8 232.5ZM604.4 426.1L602.9 426.4L601.3 426.4L599.9 426.1L598.7 425.5L598.2 424.8L598.2 424L598.8 423.3L599.9 422.7L601.4 422.4L603 422.4L604.5 422.7L605.6 423.3L606.2 424L606.2 424.8L605.5 425.6ZM120.1 308.9L118.6 309.2L117 309.2L115.5 308.9L114.4 308.3L113.8 307.5L113.8 306.8L114.5 306L115.6 305.5L117.1 305.2L118.7 305.2L120.1 305.5L121.3 306.1L121.8 306.8L121.8 307.6L121.2 308.3ZM370.8 502L369.3 502.3L367.8 502.3L366.3 501.9L365.2 501.4L364.6 500.6L364.6 499.8L365.2 499.1L366.4 498.5L367.9 498.2L369.5 498.3L370.9 498.6L372 499.1L372.6 499.9L372.6 500.7L372 501.4Z\"/><g class=\"iso-dots\" data-tone=\"mid\"><circle cx=\"351.4\" cy=\"231.3\" r=\"0.5\"/><circle cx=\"602.2\" cy=\"424.4\" r=\"0.5\"/><circle cx=\"117.8\" cy=\"307.2\" r=\"0.5\"/><circle cx=\"368.6\" cy=\"500.3\" r=\"0.5\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M119.5 310.7L119.7 310.2L120.3 309.8L126.5 307.8L127.5 307.7L128.4 307.8L129.1 308.1L288.9 431.1L289.2 431.5L289.2 432.5L289 433L288.3 433.3L282.1 435.4L281.2 435.5L280.3 435.4L279.5 435.1L119.8 312.1L119.5 311.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M289.2 432.5L289 433L289 432L289.2 431.5ZM289 433L288.3 433.3L288.3 432.4L289 432ZM288.3 433.3L282.1 435.4L282.1 434.4L288.3 432.4Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M282.1 435.4L281.2 435.5L281.2 434.5L282.1 434.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M281.2 435.5L280.3 435.4L280.3 434.4L281.2 434.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M280.3 435.4L279.5 435.1L279.5 434.1L280.3 434.4ZM279.5 435.1L119.8 312.1L119.8 311.1L279.5 434.1ZM119.8 312.1L119.5 311.6L119.5 310.7L119.8 311.1Z\"/><path class=\"iso-top\" d=\"M288.9 431.1L289.2 431.5L289 432L288.3 432.4L282.1 434.4L281.2 434.5L280.3 434.4L279.5 434.1L119.8 311.1L119.5 310.7L119.7 310.2L120.3 309.8L126.5 307.8L127.5 307.7L128.4 307.8L129.1 308.1Z\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M119.5 310.7L119.7 310.2L120.3 309.8L126.5 307.8L127.5 307.7L128.4 307.8L129.1 308.1L288.9 431.1L289.2 431.5M289.2 432.5L289 433L288.3 433.3L282.1 435.4L281.2 435.5L280.3 435.4L279.5 435.1L119.8 312.1L119.5 311.6M289.2 431.5L289.2 432.5M119.5 310.7L119.5 311.6\"/></g><path class=\"iso-line\" data-tone=\"lo\" d=\"M130.9 310.8L128.1 311.7M134.9 313.9L132.1 314.8M139 317.1L136.2 318M143 320.2L140.2 321.1M151.1 326.4L148.3 327.3M155.2 329.5L152.4 330.4M159.2 332.6L156.4 333.5M163.3 335.7L160.5 336.6M171.4 342L168.5 342.9M175.4 345.1L172.6 346M179.4 348.2L176.6 349.1M183.5 351.3L180.7 352.2M191.6 357.5L188.8 358.4M195.6 360.6L192.8 361.6M199.7 363.8L196.9 364.7M203.7 366.9L200.9 367.8M211.8 373.1L209 374M215.8 376.2L213 377.1M219.9 379.3L217.1 380.2M223.9 382.4L221.1 383.4M232 388.7L229.2 389.6M236.1 391.8L233.3 392.7M240.1 394.9L237.3 395.8M244.2 398L241.4 398.9M252.2 404.2L249.4 405.2M256.3 407.4L253.5 408.3M260.3 410.5L257.5 411.4M264.4 413.6L261.6 414.5M272.5 419.8L269.7 420.7M276.5 422.9L273.7 423.8M280.6 426L277.8 427M284.6 429.2L281.8 430.1\"/><path class=\"iso-line\" data-tone=\"mid\" d=\"M147.1 323.3L141.8 325M167.3 338.8L162 340.6M187.5 354.4L182.2 356.1M207.8 370L202.5 371.7M228 385.6L222.7 387.3M248.2 401.1L242.9 402.9M268.4 416.7L263.1 418.4\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M290.4 445.3L290.7 444.8L291.4 444.3L303.3 440.5L304.4 440.3L305.5 440.4L306.4 440.8L374.7 493.4L375.1 494L375.1 495.3L374.8 495.8L374.1 496.3L362.2 500.1L361.1 500.3L360 500.2L359.1 499.8L290.8 447.2L290.4 446.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M375.1 495.3L374.8 495.8L374.8 494.6L375.1 494ZM374.8 495.8L374.1 496.3L374.1 495L374.8 494.6ZM374.1 496.3L362.2 500.1L362.2 498.8L374.1 495Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M362.2 500.1L361.1 500.3L361.1 499L362.2 498.8Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M361.1 500.3L360 500.2L360 498.9L361.1 499Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M360 500.2L359.1 499.8L359.1 498.5L360 498.9ZM359.1 499.8L290.8 447.2L290.8 445.9L359.1 498.5ZM290.8 447.2L290.4 446.6L290.4 445.3L290.8 445.9Z\"/><path class=\"iso-top\" d=\"M374.7 493.4L375.1 494L374.8 494.6L374.1 495L362.2 498.8L361.1 499L360 498.9L359.1 498.5L290.8 445.9L290.4 445.3L290.7 444.8L291.4 444.3L303.3 440.5L304.4 440.3L305.5 440.4L306.4 440.8Z\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M290.4 445.3L290.7 444.8L291.4 444.3L303.3 440.5L304.4 440.3L305.5 440.4L306.4 440.8L374.7 493.4L375.1 494M375.1 495.3L374.8 495.8L374.1 496.3L362.2 500.1L361.1 500.3L360 500.2L359.1 499.8L290.8 447.2L290.4 446.6M375.1 494L375.1 495.3M290.4 445.3L290.4 446.6\"/></g><text class=\"iso-face-text\" data-tone=\"hi\" transform=\"matrix(1.011 0.779 -1.557 0.506 299.921 447.11)\" font-size=\"3.6\" text-anchor=\"start\">5,70 x 3,00 m</text><g class=\"iso-dots\" data-tone=\"mid\"><circle cx=\"299.6\" cy=\"444.1\" r=\"0.42\"/><circle cx=\"365.9\" cy=\"495.2\" r=\"0.42\"/></g><defs><radialGradient id=\"ca-glow-g\"><stop offset=\"0\" class=\"ca-s0\"/><stop offset=\".45\" class=\"ca-s1\"/><stop offset=\"1\" class=\"ca-s2\"/></radialGradient></defs><ellipse class=\"ca-glow\" cx=\"389.6\" cy=\"219.1\" rx=\"278.9\" ry=\"161.5\" fill=\"url(#ca-glow-g)\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M307.7 301.9L308.2 299.8L309.5 297.7L311.6 295.8L314.5 294.1L317.9 292.7L321.7 291.7L325.9 291.1L330.3 290.9L334.6 291.2L338.8 291.9L342.6 292.9L346 294.3L348.7 296L350.7 298L351.9 300.1L352.3 302.2L352.3 307.1L351.8 309.2L350.5 311.3L348.4 313.2L345.6 314.9L342.1 316.3L338.3 317.3L334.1 317.9L329.7 318L325.4 317.8L321.2 317.1L317.4 316.1L314 314.7L311.3 313L309.3 311L308.1 308.9L307.7 306.8Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M352.3 307.1L351.8 309.2L351.8 304.4L352.3 302.2ZM351.8 309.2L350.5 311.3L350.5 306.5L351.8 304.4ZM350.5 311.3L348.4 313.2L348.4 308.4L350.5 306.5ZM348.4 313.2L345.6 314.9L345.6 310.1L348.4 308.4ZM345.6 314.9L342.1 316.3L342.1 311.4L345.6 310.1Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M342.1 316.3L338.3 317.3L338.3 312.4L342.1 311.4ZM338.3 317.3L334.1 317.9L334.1 313L338.3 312.4ZM334.1 317.9L329.7 318L329.7 313.2L334.1 313Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M329.7 318L325.4 317.8L325.4 313L329.7 313.2ZM325.4 317.8L321.2 317.1L321.2 312.3L325.4 313ZM321.2 317.1L317.4 316.1L317.4 311.3L321.2 312.3Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M317.4 316.1L314 314.7L314 309.9L317.4 311.3ZM314 314.7L311.3 313L311.3 308.2L314 309.9ZM311.3 313L309.3 311L309.3 306.2L311.3 308.2ZM309.3 311L308.1 308.9L308.1 304.1L309.3 306.2ZM308.1 308.9L307.7 306.8L307.7 301.9L308.1 304.1Z\"/><path class=\"iso-top\" d=\"M342.1 311.4L338.3 312.4L334.1 313L329.7 313.2L325.4 313L321.2 312.3L317.4 311.3L314 309.9L311.3 308.2L309.3 306.2L308.1 304.1L307.7 301.9L308.2 299.8L309.5 297.7L311.6 295.8L314.5 294.1L317.9 292.7L321.7 291.7L325.9 291.1L330.3 290.9L334.6 291.2L338.8 291.9L342.6 292.9L346 294.3L348.7 296L350.7 298L351.9 300.1L352.3 302.2L351.8 304.4L350.5 306.5L348.4 308.4L345.6 310.1Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M352.3 302.2L351.8 304.4L350.5 306.5L348.4 308.4L345.6 310.1L342.1 311.4L338.3 312.4L334.1 313L329.7 313.2L325.4 313L321.2 312.3L317.4 311.3L314 309.9L311.3 308.2L309.3 306.2L308.1 304.1L307.7 301.9\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M352.3 302.2L351.1 304.3L349.8 306.3L347.8 308.2L345 309.8L341.7 311.1L338 312.1L333.9 312.7L329.7 312.9L325.5 312.6L321.5 312L317.8 311L314.6 309.6L311.9 308L310 306.1L308.8 304L307.7 301.9\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M307.7 301.9L308.2 299.8L309.5 297.7L311.6 295.8L314.5 294.1L317.9 292.7L321.7 291.7L325.9 291.1L330.3 290.9L334.6 291.2L338.8 291.9L342.6 292.9L346 294.3L348.7 296L350.7 298L351.9 300.1L352.3 302.2M352.3 307.1L351.8 309.2L350.5 311.3L348.4 313.2L345.6 314.9L342.1 316.3L338.3 317.3L334.1 317.9L329.7 318L325.4 317.8L321.2 317.1L317.4 316.1L314 314.7L311.3 313L309.3 311L308.1 308.9L307.7 306.8M307.7 301.9L307.7 306.8M352.3 302.2L352.3 307.1\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M318.9 258.1L319.4 256.9L320.5 255.8L322 254.8L323.9 254L326.2 253.4L328.6 253.1L331.1 253.1L333.5 253.4L335.8 253.9L337.8 254.7L339.3 255.6L340.5 256.8L341.1 258L341.1 259.2L341.1 302.6L340.6 303.8L339.5 305L338 306L336.1 306.8L333.8 307.3L331.4 307.6L328.9 307.6L326.5 307.4L324.2 306.8L322.2 306.1L320.7 305.1L319.5 304L319 302.8L318.9 301.5Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M341.1 302.6L340.6 303.8L340.6 260.4L341.1 259.2ZM340.6 303.8L339.5 305L339.5 261.6L340.6 260.4ZM339.5 305L338 306L338 262.6L339.5 261.6ZM338 306L336.1 306.8L336.1 263.3L338 262.6Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M336.1 306.8L333.8 307.3L333.8 263.9L336.1 263.3ZM333.8 307.3L331.4 307.6L331.4 264.2L333.8 263.9ZM331.4 307.6L328.9 307.6L328.9 264.2L331.4 264.2Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M328.9 307.6L326.5 307.4L326.5 264L328.9 264.2ZM326.5 307.4L324.2 306.8L324.2 263.4L326.5 264Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M324.2 306.8L322.2 306.1L322.2 262.7L324.2 263.4ZM322.2 306.1L320.7 305.1L320.7 261.7L322.2 262.7ZM320.7 305.1L319.5 304L319.5 260.6L320.7 261.7ZM319.5 304L319 302.8L319 259.4L319.5 260.6ZM319 302.8L318.9 301.5L318.9 258.1L319 259.4Z\"/><path class=\"iso-top\" d=\"M336.1 263.3L333.8 263.9L331.4 264.2L328.9 264.2L326.5 264L324.2 263.4L322.2 262.7L320.7 261.7L319.5 260.6L319 259.4L318.9 258.1L319.4 256.9L320.5 255.8L322 254.8L323.9 254L326.2 253.4L328.6 253.1L331.1 253.1L333.5 253.4L335.8 253.9L337.8 254.7L339.3 255.6L340.5 256.8L341.1 258L341.1 259.2L340.6 260.4L339.5 261.6L338 262.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M341.1 259.2L340.6 260.4L339.5 261.6L338 262.6L336.1 263.3L333.8 263.9L331.4 264.2L328.9 264.2L326.5 264L324.2 263.4L322.2 262.7L320.7 261.7L319.5 260.6L319 259.4L318.9 258.1\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M318.9 258.1L319.4 256.9L320.5 255.8L322 254.8L323.9 254L326.2 253.4L328.6 253.1L331.1 253.1L333.5 253.4L335.8 253.9L337.8 254.7L339.3 255.6L340.5 256.8L341.1 258L341.1 259.2M341.1 302.6L340.6 303.8L339.5 305L338 306L336.1 306.8L333.8 307.3L331.4 307.6L328.9 307.6L326.5 307.4L324.2 306.8L322.2 306.1L320.7 305.1L319.5 304L319 302.8L318.9 301.5M318.9 258.1L318.9 301.5M341.1 259.2L341.1 302.6\"/></g><path class=\"iso-line\" data-tone=\"faint\" d=\"M341.1 294L341 294.8L340.8 295.5L340.3 296.2L339.7 296.8L338.8 297.4L337.9 298L336.8 298.5L335.6 298.9L334.3 299.2L332.9 299.4L331.5 299.6L330 299.6L328.6 299.6L327.1 299.4L325.7 299.2L324.4 298.9L323.2 298.5L322.1 298L321.2 297.4L320.4 296.8L319.7 296.2L319.2 295.5L319 294.8L318.9 294M341.1 278L341 278.7L340.8 279.4L340.3 280.1L339.7 280.8L338.8 281.4L337.9 281.9L336.8 282.4L335.6 282.8L334.3 283.1L332.9 283.3L331.5 283.5L330 283.5L328.6 283.5L327.1 283.3L325.7 283.1L324.4 282.8L323.2 282.4L322.1 281.9L321.2 281.4L320.4 280.8L319.7 280.1L319.2 279.4L319 278.7L318.9 278M341.1 265.1L341 265.8L340.8 266.5L340.3 267.2L339.7 267.9L338.8 268.5L337.9 269L336.8 269.5L335.6 269.9L334.3 270.2L332.9 270.5L331.5 270.6L330 270.7L328.6 270.6L327.1 270.5L325.7 270.2L324.4 269.9L323.2 269.5L322.1 269L321.2 268.5L320.4 267.9L319.7 267.2L319.2 266.5L319 265.8L318.9 265.1\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M313.3 252.1L313.7 250.5L314.7 248.9L316.2 247.5L318.3 246.3L320.9 245.2L323.8 244.5L327 244L330.2 243.9L333.5 244.1L336.6 244.6L339.5 245.4L342 246.4L344 247.7L345.5 249.1L346.4 250.7L346.7 252.4L346.7 258.8L346.3 260.4L345.4 262L343.8 263.4L341.7 264.7L339.1 265.7L336.2 266.4L333.1 266.9L329.8 267L326.5 266.8L323.4 266.3L320.5 265.6L318 264.5L316 263.2L314.5 261.8L313.6 260.2L313.3 258.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M346.7 258.8L346.3 260.4L346.3 254L346.7 252.4ZM346.3 260.4L345.4 262L345.4 255.5L346.3 254ZM345.4 262L343.8 263.4L343.8 257L345.4 255.5ZM343.8 263.4L341.7 264.7L341.7 258.2L343.8 257ZM341.7 264.7L339.1 265.7L339.1 259.2L341.7 258.2Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M339.1 265.7L336.2 266.4L336.2 260L339.1 259.2ZM336.2 266.4L333.1 266.9L333.1 260.5L336.2 260ZM333.1 266.9L329.8 267L329.8 260.6L333.1 260.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M329.8 267L326.5 266.8L326.5 260.4L329.8 260.6ZM326.5 266.8L323.4 266.3L323.4 259.9L326.5 260.4ZM323.4 266.3L320.5 265.6L320.5 259.1L323.4 259.9Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M320.5 265.6L318 264.5L318 258.1L320.5 259.1ZM318 264.5L316 263.2L316 256.8L318 258.1ZM316 263.2L314.5 261.8L314.5 255.3L316 256.8ZM314.5 261.8L313.6 260.2L313.6 253.8L314.5 255.3ZM313.6 260.2L313.3 258.6L313.3 252.1L313.6 253.8Z\"/><path class=\"iso-top\" d=\"M339.1 259.2L336.2 260L333.1 260.5L329.8 260.6L326.5 260.4L323.4 259.9L320.5 259.1L318 258.1L316 256.8L314.5 255.3L313.6 253.8L313.3 252.1L313.7 250.5L314.7 248.9L316.2 247.5L318.3 246.3L320.9 245.2L323.8 244.5L327 244L330.2 243.9L333.5 244.1L336.6 244.6L339.5 245.4L342 246.4L344 247.7L345.5 249.1L346.4 250.7L346.7 252.4L346.3 254L345.4 255.5L343.8 257L341.7 258.2Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M346.7 252.4L346.3 254L345.4 255.5L343.8 257L341.7 258.2L339.1 259.2L336.2 260L333.1 260.5L329.8 260.6L326.5 260.4L323.4 259.9L320.5 259.1L318 258.1L316 256.8L314.5 255.3L313.6 253.8L313.3 252.1\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M346.7 252.4L345.6 253.9L344.7 255.4L343.2 256.8L341.1 258L338.7 258.9L335.9 259.7L332.9 260.1L329.8 260.2L326.7 260.1L323.7 259.6L321 258.8L318.6 257.8L316.6 256.6L315.2 255.2L314.3 253.7L313.3 252.1\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M313.3 252.1L313.7 250.5L314.7 248.9L316.2 247.5L318.3 246.3L320.9 245.2L323.8 244.5L327 244L330.2 243.9L333.5 244.1L336.6 244.6L339.5 245.4L342 246.4L344 247.7L345.5 249.1L346.4 250.7L346.7 252.4M346.7 258.8L346.3 260.4L345.4 262L343.8 263.4L341.7 264.7L339.1 265.7L336.2 266.4L333.1 266.9L329.8 267L326.5 266.8L323.4 266.3L320.5 265.6L318 264.5L316 263.2L314.5 261.8L313.6 260.2L313.3 258.6M313.3 252.1L313.3 258.6M346.7 252.4L346.7 258.8\"/></g><g class=\"iso-dots\" data-tone=\"mid\"><circle cx=\"326.1\" cy=\"311.2\" r=\"0.5\"/><circle cx=\"311.8\" cy=\"300.2\" r=\"0.5\"/><circle cx=\"333.9\" cy=\"293\" r=\"0.5\"/><circle cx=\"348.2\" cy=\"304\" r=\"0.5\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M433.1 398.5L433.6 396.3L434.9 394.2L437 392.3L439.8 390.6L443.3 389.3L447.1 388.3L451.3 387.7L455.7 387.5L460 387.7L464.2 388.4L468 389.4L471.4 390.9L474.1 392.6L476.1 394.5L477.3 396.6L477.7 398.8L477.7 403.6L477.2 405.8L475.9 407.8L473.8 409.8L470.9 411.4L467.5 412.8L463.6 413.8L459.5 414.4L455.1 414.6L450.8 414.3L446.6 413.7L442.8 412.6L439.4 411.2L436.7 409.5L434.7 407.6L433.5 405.5L433.1 403.3Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M477.7 403.6L477.2 405.8L477.2 400.9L477.7 398.8ZM477.2 405.8L475.9 407.8L475.9 403L477.2 400.9ZM475.9 407.8L473.8 409.8L473.8 404.9L475.9 403ZM473.8 409.8L470.9 411.4L470.9 406.6L473.8 404.9ZM470.9 411.4L467.5 412.8L467.5 408L470.9 406.6Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M467.5 412.8L463.6 413.8L463.6 409L467.5 408ZM463.6 413.8L459.5 414.4L459.5 409.6L463.6 409ZM459.5 414.4L455.1 414.6L455.1 409.8L459.5 409.6Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M455.1 414.6L450.8 414.3L450.8 409.5L455.1 409.8ZM450.8 414.3L446.6 413.7L446.6 408.9L450.8 409.5ZM446.6 413.7L442.8 412.6L442.8 407.8L446.6 408.9Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M442.8 412.6L439.4 411.2L439.4 406.4L442.8 407.8ZM439.4 411.2L436.7 409.5L436.7 404.7L439.4 406.4ZM436.7 409.5L434.7 407.6L434.7 402.8L436.7 404.7ZM434.7 407.6L433.5 405.5L433.5 400.7L434.7 402.8ZM433.5 405.5L433.1 403.3L433.1 398.5L433.5 400.7Z\"/><path class=\"iso-top\" d=\"M467.5 408L463.6 409L459.5 409.6L455.1 409.8L450.8 409.5L446.6 408.9L442.8 407.8L439.4 406.4L436.7 404.7L434.7 402.8L433.5 400.7L433.1 398.5L433.6 396.3L434.9 394.2L437 392.3L439.8 390.6L443.3 389.3L447.1 388.3L451.3 387.7L455.7 387.5L460 387.7L464.2 388.4L468 389.4L471.4 390.9L474.1 392.6L476.1 394.5L477.3 396.6L477.7 398.8L477.2 400.9L475.9 403L473.8 404.9L470.9 406.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M477.7 398.8L477.2 400.9L475.9 403L473.8 404.9L470.9 406.6L467.5 408L463.6 409L459.5 409.6L455.1 409.8L450.8 409.5L446.6 408.9L442.8 407.8L439.4 406.4L436.7 404.7L434.7 402.8L433.5 400.7L433.1 398.5\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M477.7 398.8L476.5 400.9L475.2 402.9L473.1 404.7L470.4 406.3L467.1 407.7L463.4 408.6L459.3 409.2L455.1 409.4L450.9 409.2L446.9 408.5L443.2 407.5L440 406.1L437.3 404.5L435.4 402.6L434.2 400.6L433.1 398.5\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M433.1 398.5L433.6 396.3L434.9 394.2L437 392.3L439.8 390.6L443.3 389.3L447.1 388.3L451.3 387.7L455.7 387.5L460 387.7L464.2 388.4L468 389.4L471.4 390.9L474.1 392.6L476.1 394.5L477.3 396.6L477.7 398.8M477.7 403.6L477.2 405.8L475.9 407.8L473.8 409.8L470.9 411.4L467.5 412.8L463.6 413.8L459.5 414.4L455.1 414.6L450.8 414.3L446.6 413.7L442.8 412.6L439.4 411.2L436.7 409.5L434.7 407.6L433.5 405.5L433.1 403.3M433.1 398.5L433.1 403.3M477.7 398.8L477.7 403.6\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M444.3 354.7L444.8 353.5L445.9 352.3L447.4 351.3L449.3 350.5L451.6 350L454 349.7L456.5 349.7L458.9 349.9L461.2 350.5L463.2 351.2L464.7 352.2L465.9 353.3L466.4 354.5L466.5 355.8L466.5 399.2L466 400.4L464.9 401.5L463.4 402.5L461.5 403.3L459.2 403.9L456.8 404.2L454.3 404.2L451.9 403.9L449.6 403.4L447.6 402.6L446.1 401.7L444.9 400.5L444.3 399.3L444.3 398.1Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M466.5 399.2L466 400.4L466 357L466.5 355.8ZM466 400.4L464.9 401.5L464.9 358.1L466 357ZM464.9 401.5L463.4 402.5L463.4 359.1L464.9 358.1ZM463.4 402.5L461.5 403.3L461.5 359.9L463.4 359.1Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M461.5 403.3L459.2 403.9L459.2 360.4L461.5 359.9ZM459.2 403.9L456.8 404.2L456.8 360.7L459.2 360.4ZM456.8 404.2L454.3 404.2L454.3 360.8L456.8 360.7Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M454.3 404.2L451.9 403.9L451.9 360.5L454.3 360.8ZM451.9 403.9L449.6 403.4L449.6 360L451.9 360.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M449.6 403.4L447.6 402.6L447.6 359.2L449.6 360ZM447.6 402.6L446.1 401.7L446.1 358.2L447.6 359.2ZM446.1 401.7L444.9 400.5L444.9 357.1L446.1 358.2ZM444.9 400.5L444.3 399.3L444.3 355.9L444.9 357.1ZM444.3 399.3L444.3 398.1L444.3 354.7L444.3 355.9Z\"/><path class=\"iso-top\" d=\"M461.5 359.9L459.2 360.4L456.8 360.7L454.3 360.8L451.9 360.5L449.6 360L447.6 359.2L446.1 358.2L444.9 357.1L444.3 355.9L444.3 354.7L444.8 353.5L445.9 352.3L447.4 351.3L449.3 350.5L451.6 350L454 349.7L456.5 349.7L458.9 349.9L461.2 350.5L463.2 351.2L464.7 352.2L465.9 353.3L466.4 354.5L466.5 355.8L466 357L464.9 358.1L463.4 359.1Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M466.5 355.8L466 357L464.9 358.1L463.4 359.1L461.5 359.9L459.2 360.4L456.8 360.7L454.3 360.8L451.9 360.5L449.6 360L447.6 359.2L446.1 358.2L444.9 357.1L444.3 355.9L444.3 354.7\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M444.3 354.7L444.8 353.5L445.9 352.3L447.4 351.3L449.3 350.5L451.6 350L454 349.7L456.5 349.7L458.9 349.9L461.2 350.5L463.2 351.2L464.7 352.2L465.9 353.3L466.4 354.5L466.5 355.8M466.5 399.2L466 400.4L464.9 401.5L463.4 402.5L461.5 403.3L459.2 403.9L456.8 404.2L454.3 404.2L451.9 403.9L449.6 403.4L447.6 402.6L446.1 401.7L444.9 400.5L444.3 399.3L444.3 398.1M444.3 354.7L444.3 398.1M466.5 355.8L466.5 399.2\"/></g><path class=\"iso-line\" data-tone=\"faint\" d=\"M466.5 390.6L466.4 391.3L466.2 392L465.7 392.7L465 393.4L464.2 394L463.3 394.5L462.2 395L461 395.4L459.7 395.7L458.3 396L456.8 396.1L455.4 396.2L453.9 396.1L452.5 396L451.1 395.7L449.8 395.4L448.6 395L447.5 394.5L446.6 394L445.7 393.4L445.1 392.7L444.6 392L444.3 391.3L444.3 390.6M466.5 374.5L466.4 375.2L466.2 375.9L465.7 376.6L465 377.3L464.2 377.9L463.3 378.4L462.2 378.9L461 379.3L459.7 379.7L458.3 379.9L456.8 380L455.4 380.1L453.9 380L452.5 379.9L451.1 379.7L449.8 379.3L448.6 378.9L447.5 378.4L446.6 377.9L445.7 377.3L445.1 376.6L444.6 375.9L444.3 375.2L444.3 374.5M466.5 361.6L466.4 362.4L466.2 363.1L465.7 363.8L465 364.4L464.2 365L463.3 365.6L462.2 366.1L461 366.5L459.7 366.8L458.3 367L456.8 367.2L455.4 367.2L453.9 367.2L452.5 367L451.1 366.8L449.8 366.5L448.6 366.1L447.5 365.6L446.6 365L445.7 364.4L445.1 363.8L444.6 363.1L444.3 362.4L444.3 361.6\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M438.7 348.7L439 347L440 345.5L441.6 344L443.7 342.8L446.3 341.8L449.2 341L452.3 340.6L455.6 340.4L458.9 340.6L462 341.1L464.9 341.9L467.4 343L469.4 344.2L470.9 345.7L471.8 347.3L472.1 348.9L472.1 355.3L471.7 356.9L470.7 358.5L469.2 359.9L467.1 361.2L464.5 362.2L461.6 363L458.4 363.4L455.2 363.6L451.9 363.4L448.8 362.9L445.9 362.1L443.4 361L441.4 359.8L439.9 358.3L439 356.7L438.7 355.1Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M472.1 355.3L471.7 356.9L471.7 350.5L472.1 348.9ZM471.7 356.9L470.7 358.5L470.7 352.1L471.7 350.5ZM470.7 358.5L469.2 359.9L469.2 353.5L470.7 352.1ZM469.2 359.9L467.1 361.2L467.1 354.8L469.2 353.5ZM467.1 361.2L464.5 362.2L464.5 355.8L467.1 354.8Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M464.5 362.2L461.6 363L461.6 356.5L464.5 355.8ZM461.6 363L458.4 363.4L458.4 357L461.6 356.5ZM458.4 363.4L455.2 363.6L455.2 357.1L458.4 357Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M455.2 363.6L451.9 363.4L451.9 357L455.2 357.1ZM451.9 363.4L448.8 362.9L448.8 356.5L451.9 357ZM448.8 362.9L445.9 362.1L445.9 355.7L448.8 356.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M445.9 362.1L443.4 361L443.4 354.6L445.9 355.7ZM443.4 361L441.4 359.8L441.4 353.3L443.4 354.6ZM441.4 359.8L439.9 358.3L439.9 351.9L441.4 353.3ZM439.9 358.3L439 356.7L439 350.3L439.9 351.9ZM439 356.7L438.7 355.1L438.7 348.7L439 350.3Z\"/><path class=\"iso-top\" d=\"M464.5 355.8L461.6 356.5L458.4 357L455.2 357.1L451.9 357L448.8 356.5L445.9 355.7L443.4 354.6L441.4 353.3L439.9 351.9L439 350.3L438.7 348.7L439 347L440 345.5L441.6 344L443.7 342.8L446.3 341.8L449.2 341L452.3 340.6L455.6 340.4L458.9 340.6L462 341.1L464.9 341.9L467.4 343L469.4 344.2L470.9 345.7L471.8 347.3L472.1 348.9L471.7 350.5L470.7 352.1L469.2 353.5L467.1 354.8Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M472.1 348.9L471.7 350.5L470.7 352.1L469.2 353.5L467.1 354.8L464.5 355.8L461.6 356.5L458.4 357L455.2 357.1L451.9 357L448.8 356.5L445.9 355.7L443.4 354.6L441.4 353.3L439.9 351.9L439 350.3L438.7 348.7\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M472.1 348.9L471 350.4L470.1 351.9L468.6 353.3L466.5 354.5L464.1 355.5L461.3 356.2L458.3 356.6L455.2 356.8L452.1 356.6L449.1 356.1L446.3 355.4L444 354.4L442 353.1L440.6 351.7L439.7 350.2L438.7 348.7\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M438.7 348.7L439 347L440 345.5L441.6 344L443.7 342.8L446.3 341.8L449.2 341L452.3 340.6L455.6 340.4L458.9 340.6L462 341.1L464.9 341.9L467.4 343L469.4 344.2L470.9 345.7L471.8 347.3L472.1 348.9M472.1 355.3L471.7 356.9L470.7 358.5L469.2 359.9L467.1 361.2L464.5 362.2L461.6 363L458.4 363.4L455.2 363.6L451.9 363.4L448.8 362.9L445.9 362.1L443.4 361L441.4 359.8L439.9 358.3L439 356.7L438.7 355.1M438.7 348.7L438.7 355.1M472.1 348.9L472.1 355.3\"/></g><g class=\"iso-dots\" data-tone=\"mid\"><circle cx=\"451.5\" cy=\"407.7\" r=\"0.5\"/><circle cx=\"437.2\" cy=\"396.7\" r=\"0.5\"/><circle cx=\"459.3\" cy=\"389.5\" r=\"0.5\"/><circle cx=\"473.6\" cy=\"400.6\" r=\"0.5\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M306.3 41.6L306.5 41.1L307.2 40.7L311.8 39.2L312.7 39.1L313.7 39.2L314.4 39.5L514.6 193.6L514.9 194.1L514.9 361.3L514.7 361.8L514.1 362.1L509.4 363.7L508.5 363.8L507.5 363.7L506.8 363.4L306.6 209.2L306.3 208.8Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M514.9 361.3L514.7 361.8L514.7 194.6L514.9 194.1ZM514.7 361.8L514.1 362.1L514.1 194.9L514.7 194.6ZM514.1 362.1L509.4 363.7L509.4 196.4L514.1 194.9Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M509.4 363.7L508.5 363.8L508.5 196.6L509.4 196.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M508.5 363.8L507.5 363.7L507.5 196.5L508.5 196.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M507.5 363.7L506.8 363.4L506.8 196.2L507.5 196.5ZM506.8 363.4L306.6 209.2L306.6 42L506.8 196.2ZM306.6 209.2L306.3 208.8L306.3 41.6L306.6 42Z\"/><path class=\"iso-top\" d=\"M514.6 193.6L514.9 194.1L514.7 194.6L514.1 194.9L509.4 196.4L508.5 196.6L507.5 196.5L506.8 196.2L306.6 42L306.3 41.6L306.5 41.1L307.2 40.7L311.8 39.2L312.7 39.1L313.7 39.2L314.4 39.5Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M514.9 194.1L514.7 194.6L514.1 194.9L509.4 196.4L508.5 196.6L507.5 196.5L506.8 196.2L306.6 42L306.3 41.6\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M514.9 194.1L514 194.4L513.6 194.6L509.1 196.1L508.4 196.2L507.9 196.2L507.4 195.9L307.3 41.9L306.3 41.6\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M306.3 41.6L306.5 41.1L307.2 40.7L311.8 39.2L312.7 39.1L313.7 39.2L314.4 39.5L514.6 193.6L514.9 194.1M514.9 361.3L514.7 361.8L514.1 362.1L509.4 363.7L508.5 363.8L507.5 363.7L506.8 363.4L306.6 209.2L306.3 208.8M514.9 194.1L514.9 361.3M306.3 41.6L306.3 208.8\"/></g><path class=\"iso-line\" data-tone=\"faint\" d=\"M346 236.4L346 85.2M386.5 267.5L386.5 116.4M426.9 298.7L426.9 147.5M467.4 329.8L467.4 178.7\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M261.7 62.6L262 61.8L262.9 61.3L305 47.7L306.3 47.4L307.8 47.6L308.8 48.1L313.9 52L314.3 52.6L314.3 203.8L314 204.5L313.1 205L271 218.7L269.7 218.9L268.2 218.8L267.2 218.3L262.1 214.4L261.7 213.7Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M314.3 203.8L314 204.5L314 53.4L314.3 52.6ZM314 204.5L313.1 205L313.1 53.9L314 53.4ZM313.1 205L271 218.7L271 67.5L313.1 53.9Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M271 218.7L269.7 218.9L269.7 67.8L271 67.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M269.7 218.9L268.2 218.8L268.2 67.6L269.7 67.8Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M268.2 218.8L267.2 218.3L267.2 67.1L268.2 67.6ZM267.2 218.3L262.1 214.4L262.1 63.2L267.2 67.1ZM262.1 214.4L261.7 213.7L261.7 62.6L262.1 63.2Z\"/><path class=\"iso-top\" d=\"M313.9 52L314.3 52.6L314 53.4L313.1 53.9L271 67.5L269.7 67.8L268.2 67.6L267.2 67.1L262.1 63.2L261.7 62.6L262 61.8L262.9 61.3L305 47.7L306.3 47.4L307.8 47.6L308.8 48.1Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M314.3 52.6L314 53.4L313.1 53.9L271 67.5L269.7 67.8L268.2 67.6L267.2 67.1L262.1 63.2L261.7 62.6\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M314.3 52.6L313.2 53.1L312.5 53.5L270.6 67.1L269.6 67.3L268.7 67.2L267.9 66.8L263 63L261.7 62.6\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M261.7 62.6L262 61.8L262.9 61.3L305 47.7L306.3 47.4L307.8 47.6L308.8 48.1L313.9 52L314.3 52.6M314.3 203.8L314 204.5L313.1 205L271 218.7L269.7 218.9L268.2 218.8L267.2 218.3L262.1 214.4L261.7 213.7M314.3 52.6L314.3 203.8M261.7 62.6L261.7 213.7\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M261.7 213.7L262 213L262.9 212.5L305 198.8L306.3 198.6L307.8 198.7L308.8 199.2L520.2 361.9L520.6 362.6L520.6 375.5L520.3 376.2L519.3 376.7L477.3 390.4L475.9 390.6L474.5 390.4L473.5 390L262.1 227.2L261.7 226.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M520.6 375.5L520.3 376.2L520.3 363.3L520.6 362.6ZM520.3 376.2L519.3 376.7L519.3 363.9L520.3 363.3ZM519.3 376.7L477.3 390.4L477.3 377.5L519.3 363.9Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M477.3 390.4L475.9 390.6L475.9 377.7L477.3 377.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M475.9 390.6L474.5 390.4L474.5 377.6L475.9 377.7Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M474.5 390.4L473.5 390L473.5 377.1L474.5 377.6ZM473.5 390L262.1 227.2L262.1 214.4L473.5 377.1ZM262.1 227.2L261.7 226.6L261.7 213.7L262.1 214.4Z\"/><path class=\"iso-top\" d=\"M520.2 361.9L520.6 362.6L520.3 363.3L519.3 363.9L477.3 377.5L475.9 377.7L474.5 377.6L473.5 377.1L262.1 214.4L261.7 213.7L262 213L262.9 212.5L305 198.8L306.3 198.6L307.8 198.7L308.8 199.2Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M520.6 362.6L520.3 363.3L519.3 363.9L477.3 377.5L475.9 377.7L474.5 377.6L473.5 377.1L262.1 214.4L261.7 213.7\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M520.6 362.6L519.5 363.1L518.7 363.5L476.9 377.1L475.9 377.3L474.9 377.2L474.2 376.8L263 214.2L261.7 213.7\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M261.7 213.7L262 213L262.9 212.5L305 198.8L306.3 198.6L307.8 198.7L308.8 199.2L520.2 361.9L520.6 362.6M520.6 375.5L520.3 376.2L519.3 376.7L477.3 390.4L475.9 390.6L474.5 390.4L473.5 390L262.1 227.2L261.7 226.6M520.6 362.6L520.6 375.5M261.7 213.7L261.7 226.6\"/></g><path class=\"iso-line\" data-tone=\"faint\" d=\"M505.9 356L468.5 368.2L276.4 220.3L313.8 208.1Z\"/><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M303.1 217.8L303.4 217.1L304.4 216.6L315.3 213.1L316.7 212.8L318.1 213L319.2 213.5L326.2 218.9L326.7 219.6L326.7 225.2L326.4 225.9L325.4 226.5L314.5 230L313.2 230.2L311.7 230.1L310.7 229.6L303.6 224.2L303.1 223.5Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M326.7 225.2L326.4 225.9L326.4 220.3L326.7 219.6ZM326.4 225.9L325.4 226.5L325.4 220.8L326.4 220.3ZM325.4 226.5L314.5 230L314.5 224.4L325.4 220.8Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M314.5 230L313.2 230.2L313.2 224.6L314.5 224.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M313.2 230.2L311.7 230.1L311.7 224.5L313.2 224.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M311.7 230.1L310.7 229.6L310.7 224L311.7 224.5ZM310.7 229.6L303.6 224.2L303.6 218.5L310.7 224ZM303.6 224.2L303.1 223.5L303.1 217.8L303.6 218.5Z\"/><path class=\"iso-top\" d=\"M326.2 218.9L326.7 219.6L326.4 220.3L325.4 220.8L314.5 224.4L313.2 224.6L311.7 224.5L310.7 224L303.6 218.5L303.1 217.8L303.4 217.1L304.4 216.6L315.3 213.1L316.7 212.8L318.1 213L319.2 213.5Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M326.7 219.6L326.4 220.3L325.4 220.8L314.5 224.4L313.2 224.6L311.7 224.5L310.7 224L303.6 218.5L303.1 217.8\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M303.1 217.8L303.4 217.1L304.4 216.6L315.3 213.1L316.7 212.8L318.1 213L319.2 213.5L326.2 218.9L326.7 219.6M326.7 225.2L326.4 225.9L325.4 226.5L314.5 230L313.2 230.2L311.7 230.1L310.7 229.6L303.6 224.2L303.1 223.5M326.7 219.6L326.7 225.2M303.1 217.8L303.1 223.5\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M303.1 72.3L303.4 71.6L304.4 71.1L315.3 67.5L316.7 67.3L318.1 67.5L319.2 68L326.2 73.4L326.7 74.1L326.7 79.7L326.4 80.4L325.4 81L314.5 84.5L313.2 84.7L311.7 84.6L310.7 84.1L303.6 78.6L303.1 78Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M326.7 79.7L326.4 80.4L326.4 74.8L326.7 74.1ZM326.4 80.4L325.4 81L325.4 75.3L326.4 74.8ZM325.4 81L314.5 84.5L314.5 78.9L325.4 75.3Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M314.5 84.5L313.2 84.7L313.2 79.1L314.5 78.9Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M313.2 84.7L311.7 84.6L311.7 78.9L313.2 79.1Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M311.7 84.6L310.7 84.1L310.7 78.5L311.7 78.9ZM310.7 84.1L303.6 78.6L303.6 73L310.7 78.5ZM303.6 78.6L303.1 78L303.1 72.3L303.6 73Z\"/><path class=\"iso-top\" d=\"M326.2 73.4L326.7 74.1L326.4 74.8L325.4 75.3L314.5 78.9L313.2 79.1L311.7 78.9L310.7 78.5L303.6 73L303.1 72.3L303.4 71.6L304.4 71.1L315.3 67.5L316.7 67.3L318.1 67.5L319.2 68Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M326.7 74.1L326.4 74.8L325.4 75.3L314.5 78.9L313.2 79.1L311.7 78.9L310.7 78.5L303.6 73L303.1 72.3\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M303.1 72.3L303.4 71.6L304.4 71.1L315.3 67.5L316.7 67.3L318.1 67.5L319.2 68L326.2 73.4L326.7 74.1M326.7 79.7L326.4 80.4L325.4 81L314.5 84.5L313.2 84.7L311.7 84.6L310.7 84.1L303.6 78.6L303.1 78M326.7 74.1L326.7 79.7M303.1 72.3L303.1 78\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M343.6 249L343.9 248.3L344.9 247.7L355.8 244.2L357.1 244L358.5 244.1L359.6 244.6L366.7 250.1L367.1 250.7L367.1 256.4L366.8 257.1L365.9 257.6L355 261.2L353.6 261.4L352.2 261.2L351.1 260.7L344 255.3L343.6 254.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M367.1 256.4L366.8 257.1L366.8 251.5L367.1 250.7ZM366.8 257.1L365.9 257.6L365.9 252L366.8 251.5ZM365.9 257.6L355 261.2L355 255.5L365.9 252Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M355 261.2L353.6 261.4L353.6 255.8L355 255.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M353.6 261.4L352.2 261.2L352.2 255.6L353.6 255.8Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M352.2 261.2L351.1 260.7L351.1 255.1L352.2 255.6ZM351.1 260.7L344 255.3L344 249.7L351.1 255.1ZM344 255.3L343.6 254.6L343.6 249L344 249.7Z\"/><path class=\"iso-top\" d=\"M366.7 250.1L367.1 250.7L366.8 251.5L365.9 252L355 255.5L353.6 255.8L352.2 255.6L351.1 255.1L344 249.7L343.6 249L343.9 248.3L344.9 247.7L355.8 244.2L357.1 244L358.5 244.1L359.6 244.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M367.1 250.7L366.8 251.5L365.9 252L355 255.5L353.6 255.8L352.2 255.6L351.1 255.1L344 249.7L343.6 249\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M343.6 249L343.9 248.3L344.9 247.7L355.8 244.2L357.1 244L358.5 244.1L359.6 244.6L366.7 250.1L367.1 250.7M367.1 256.4L366.8 257.1L365.9 257.6L355 261.2L353.6 261.4L352.2 261.2L351.1 260.7L344 255.3L343.6 254.6M367.1 250.7L367.1 256.4M343.6 249L343.6 254.6\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M343.6 103.5L343.9 102.8L344.9 102.2L355.8 98.7L357.1 98.5L358.5 98.6L359.6 99.1L366.7 104.6L367.1 105.2L367.1 110.9L366.8 111.6L365.9 112.1L355 115.6L353.6 115.9L352.2 115.7L351.1 115.2L344 109.8L343.6 109.1Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M367.1 110.9L366.8 111.6L366.8 105.9L367.1 105.2ZM366.8 111.6L365.9 112.1L365.9 106.5L366.8 105.9ZM365.9 112.1L355 115.6L355 110L365.9 106.5Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M355 115.6L353.6 115.9L353.6 110.2L355 110Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M353.6 115.9L352.2 115.7L352.2 110.1L353.6 110.2Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M352.2 115.7L351.1 115.2L351.1 109.6L352.2 110.1ZM351.1 115.2L344 109.8L344 104.2L351.1 109.6ZM344 109.8L343.6 109.1L343.6 103.5L344 104.2Z\"/><path class=\"iso-top\" d=\"M366.7 104.6L367.1 105.2L366.8 105.9L365.9 106.5L355 110L353.6 110.2L352.2 110.1L351.1 109.6L344 104.2L343.6 103.5L343.9 102.8L344.9 102.2L355.8 98.7L357.1 98.5L358.5 98.6L359.6 99.1Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M367.1 105.2L366.8 105.9L365.9 106.5L355 110L353.6 110.2L352.2 110.1L351.1 109.6L344 104.2L343.6 103.5\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M343.6 103.5L343.9 102.8L344.9 102.2L355.8 98.7L357.1 98.5L358.5 98.6L359.6 99.1L366.7 104.6L367.1 105.2M367.1 110.9L366.8 111.6L365.9 112.1L355 115.6L353.6 115.9L352.2 115.7L351.1 115.2L344 109.8L343.6 109.1M367.1 105.2L367.1 110.9M343.6 103.5L343.6 109.1\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M384 280.1L384.3 279.4L385.3 278.9L396.2 275.3L397.6 275.1L399 275.3L400.1 275.8L407.1 281.2L407.6 281.9L407.6 287.5L407.3 288.2L406.3 288.8L395.4 292.3L394 292.5L392.6 292.4L391.6 291.9L384.5 286.4L384 285.8Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M407.6 287.5L407.3 288.2L407.3 282.6L407.6 281.9ZM407.3 288.2L406.3 288.8L406.3 283.1L407.3 282.6ZM406.3 288.8L395.4 292.3L395.4 286.7L406.3 283.1Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M395.4 292.3L394 292.5L394 286.9L395.4 286.7Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M394 292.5L392.6 292.4L392.6 286.7L394 286.9Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M392.6 292.4L391.6 291.9L391.6 286.3L392.6 286.7ZM391.6 291.9L384.5 286.4L384.5 280.8L391.6 286.3ZM384.5 286.4L384 285.8L384 280.1L384.5 280.8Z\"/><path class=\"iso-top\" d=\"M407.1 281.2L407.6 281.9L407.3 282.6L406.3 283.1L395.4 286.7L394 286.9L392.6 286.7L391.6 286.3L384.5 280.8L384 280.1L384.3 279.4L385.3 278.9L396.2 275.3L397.6 275.1L399 275.3L400.1 275.8Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M407.6 281.9L407.3 282.6L406.3 283.1L395.4 286.7L394 286.9L392.6 286.7L391.6 286.3L384.5 280.8L384 280.1\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M384 280.1L384.3 279.4L385.3 278.9L396.2 275.3L397.6 275.1L399 275.3L400.1 275.8L407.1 281.2L407.6 281.9M407.6 287.5L407.3 288.2L406.3 288.8L395.4 292.3L394 292.5L392.6 292.4L391.6 291.9L384.5 286.4L384 285.8M407.6 281.9L407.6 287.5M384 280.1L384 285.8\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M384 134.6L384.3 133.9L385.3 133.4L396.2 129.8L397.6 129.6L399 129.8L400.1 130.2L407.1 135.7L407.6 136.4L407.6 142L407.3 142.7L406.3 143.2L395.4 146.8L394 147L392.6 146.9L391.6 146.4L384.5 140.9L384 140.2Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M407.6 142L407.3 142.7L407.3 137.1L407.6 136.4ZM407.3 142.7L406.3 143.2L406.3 137.6L407.3 137.1ZM406.3 143.2L395.4 146.8L395.4 141.2L406.3 137.6Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M395.4 146.8L394 147L394 141.4L395.4 141.2Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M394 147L392.6 146.9L392.6 141.2L394 141.4Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M392.6 146.9L391.6 146.4L391.6 140.7L392.6 141.2ZM391.6 146.4L384.5 140.9L384.5 135.3L391.6 140.7ZM384.5 140.9L384 140.2L384 134.6L384.5 135.3Z\"/><path class=\"iso-top\" d=\"M407.1 135.7L407.6 136.4L407.3 137.1L406.3 137.6L395.4 141.2L394 141.4L392.6 141.2L391.6 140.7L384.5 135.3L384 134.6L384.3 133.9L385.3 133.4L396.2 129.8L397.6 129.6L399 129.8L400.1 130.2Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M407.6 136.4L407.3 137.1L406.3 137.6L395.4 141.2L394 141.4L392.6 141.2L391.6 140.7L384.5 135.3L384 134.6\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M384 134.6L384.3 133.9L385.3 133.4L396.2 129.8L397.6 129.6L399 129.8L400.1 130.2L407.1 135.7L407.6 136.4M407.6 142L407.3 142.7L406.3 143.2L395.4 146.8L394 147L392.6 146.9L391.6 146.4L384.5 140.9L384 140.2M407.6 136.4L407.6 142M384 134.6L384 140.2\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M424.5 311.3L424.8 310.6L425.8 310L436.7 306.5L438 306.3L439.4 306.4L440.5 306.9L447.6 312.3L448 313L448 318.7L447.7 319.4L446.8 319.9L435.9 323.4L434.5 323.7L433.1 323.5L432 323L424.9 317.6L424.5 316.9Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M448 318.7L447.7 319.4L447.7 313.7L448 313ZM447.7 319.4L446.8 319.9L446.8 314.3L447.7 313.7ZM446.8 319.9L435.9 323.4L435.9 317.8L446.8 314.3Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M435.9 323.4L434.5 323.7L434.5 318L435.9 317.8Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M434.5 323.7L433.1 323.5L433.1 317.9L434.5 318Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M433.1 323.5L432 323L432 317.4L433.1 317.9ZM432 323L424.9 317.6L424.9 312L432 317.4ZM424.9 317.6L424.5 316.9L424.5 311.3L424.9 312Z\"/><path class=\"iso-top\" d=\"M447.6 312.3L448 313L447.7 313.7L446.8 314.3L435.9 317.8L434.5 318L433.1 317.9L432 317.4L424.9 312L424.5 311.3L424.8 310.6L425.8 310L436.7 306.5L438 306.3L439.4 306.4L440.5 306.9Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M448 313L447.7 313.7L446.8 314.3L435.9 317.8L434.5 318L433.1 317.9L432 317.4L424.9 312L424.5 311.3\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M424.5 311.3L424.8 310.6L425.8 310L436.7 306.5L438 306.3L439.4 306.4L440.5 306.9L447.6 312.3L448 313M448 318.7L447.7 319.4L446.8 319.9L435.9 323.4L434.5 323.7L433.1 323.5L432 323L424.9 317.6L424.5 316.9M448 313L448 318.7M424.5 311.3L424.5 316.9\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M424.5 165.8L424.8 165.1L425.8 164.5L436.7 161L438 160.8L439.4 160.9L440.5 161.4L447.6 166.8L448 167.5L448 173.1L447.7 173.9L446.8 174.4L435.9 177.9L434.5 178.2L433.1 178L432 177.5L424.9 172.1L424.5 171.4Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M448 173.1L447.7 173.9L447.7 168.2L448 167.5ZM447.7 173.9L446.8 174.4L446.8 168.8L447.7 168.2ZM446.8 174.4L435.9 177.9L435.9 172.3L446.8 168.8Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M435.9 177.9L434.5 178.2L434.5 172.5L435.9 172.3Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M434.5 178.2L433.1 178L433.1 172.4L434.5 172.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M433.1 178L432 177.5L432 171.9L433.1 172.4ZM432 177.5L424.9 172.1L424.9 166.4L432 171.9ZM424.9 172.1L424.5 171.4L424.5 165.8L424.9 166.4Z\"/><path class=\"iso-top\" d=\"M447.6 166.8L448 167.5L447.7 168.2L446.8 168.8L435.9 172.3L434.5 172.5L433.1 172.4L432 171.9L424.9 166.4L424.5 165.8L424.8 165.1L425.8 164.5L436.7 161L438 160.8L439.4 160.9L440.5 161.4Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M448 167.5L447.7 168.2L446.8 168.8L435.9 172.3L434.5 172.5L433.1 172.4L432 171.9L424.9 166.4L424.5 165.8\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M424.5 165.8L424.8 165.1L425.8 164.5L436.7 161L438 160.8L439.4 160.9L440.5 161.4L447.6 166.8L448 167.5M448 173.1L447.7 173.9L446.8 174.4L435.9 177.9L434.5 178.2L433.1 178L432 177.5L424.9 172.1L424.5 171.4M448 167.5L448 173.1M424.5 165.8L424.5 171.4\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M464.9 342.4L465.2 341.7L466.2 341.2L477.1 337.6L478.5 337.4L479.9 337.6L481 338L488 343.5L488.5 344.2L488.5 349.8L488.2 350.5L487.2 351L476.3 354.6L474.9 354.8L473.5 354.7L472.5 354.2L465.4 348.7L464.9 348Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M488.5 349.8L488.2 350.5L488.2 344.9L488.5 344.2ZM488.2 350.5L487.2 351L487.2 345.4L488.2 344.9ZM487.2 351L476.3 354.6L476.3 349L487.2 345.4Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M476.3 354.6L474.9 354.8L474.9 349.2L476.3 349Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M474.9 354.8L473.5 354.7L473.5 349L474.9 349.2Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M473.5 354.7L472.5 354.2L472.5 348.5L473.5 349ZM472.5 354.2L465.4 348.7L465.4 343.1L472.5 348.5ZM465.4 348.7L464.9 348L464.9 342.4L465.4 343.1Z\"/><path class=\"iso-top\" d=\"M488 343.5L488.5 344.2L488.2 344.9L487.2 345.4L476.3 349L474.9 349.2L473.5 349L472.5 348.5L465.4 343.1L464.9 342.4L465.2 341.7L466.2 341.2L477.1 337.6L478.5 337.4L479.9 337.6L481 338Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M488.5 344.2L488.2 344.9L487.2 345.4L476.3 349L474.9 349.2L473.5 349L472.5 348.5L465.4 343.1L464.9 342.4\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M464.9 342.4L465.2 341.7L466.2 341.2L477.1 337.6L478.5 337.4L479.9 337.6L481 338L488 343.5L488.5 344.2M488.5 349.8L488.2 350.5L487.2 351L476.3 354.6L474.9 354.8L473.5 354.7L472.5 354.2L465.4 348.7L464.9 348M488.5 344.2L488.5 349.8M464.9 342.4L464.9 348\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M464.9 196.9L465.2 196.2L466.2 195.7L477.1 192.1L478.5 191.9L479.9 192L481 192.5L488 198L488.5 198.7L488.5 204.3L488.2 205L487.2 205.5L476.3 209.1L474.9 209.3L473.5 209.1L472.5 208.7L465.4 203.2L464.9 202.5Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M488.5 204.3L488.2 205L488.2 199.4L488.5 198.7ZM488.2 205L487.2 205.5L487.2 199.9L488.2 199.4ZM487.2 205.5L476.3 209.1L476.3 203.4L487.2 199.9Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M476.3 209.1L474.9 209.3L474.9 203.7L476.3 203.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M474.9 209.3L473.5 209.1L473.5 203.5L474.9 203.7Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M473.5 209.1L472.5 208.7L472.5 203L473.5 203.5ZM472.5 208.7L465.4 203.2L465.4 197.6L472.5 203ZM465.4 203.2L464.9 202.5L464.9 196.9L465.4 197.6Z\"/><path class=\"iso-top\" d=\"M488 198L488.5 198.7L488.2 199.4L487.2 199.9L476.3 203.4L474.9 203.7L473.5 203.5L472.5 203L465.4 197.6L464.9 196.9L465.2 196.2L466.2 195.7L477.1 192.1L478.5 191.9L479.9 192L481 192.5Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M488.5 198.7L488.2 199.4L487.2 199.9L476.3 203.4L474.9 203.7L473.5 203.5L472.5 203L465.4 197.6L464.9 196.9\"/><path class=\"iso-line iso-edge\" data-tone=\"lo\" d=\"M464.9 196.9L465.2 196.2L466.2 195.7L477.1 192.1L478.5 191.9L479.9 192L481 192.5L488 198L488.5 198.7M488.5 204.3L488.2 205L487.2 205.5L476.3 209.1L474.9 209.3L473.5 209.1L472.5 208.7L465.4 203.2L464.9 202.5M488.5 198.7L488.5 204.3M464.9 196.9L464.9 202.5\"/></g><g class=\"ca-tubes\"><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M309.9 79.8L310.1 78.9L310.9 78.1L312.2 77.5L313.8 77.2L315.5 77.2L317.2 77.4L318.6 77.9L319.5 78.7L319.9 79.5L319.9 217.8L319.7 218.7L318.9 219.4L317.6 220L316 220.4L314.3 220.4L312.6 220.2L311.3 219.6L310.3 218.9L309.9 218.1Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M319.9 217.8L319.7 218.7L319.7 80.4L319.9 79.5ZM319.7 218.7L318.9 219.4L318.9 81.2L319.7 80.4ZM318.9 219.4L317.6 220L317.6 81.7L318.9 81.2Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M317.6 220L316 220.4L316 82.1L317.6 81.7ZM316 220.4L314.3 220.4L314.3 82.1L316 82.1Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M314.3 220.4L312.6 220.2L312.6 81.9L314.3 82.1Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M312.6 220.2L311.3 219.6L311.3 81.4L312.6 81.9ZM311.3 219.6L310.3 218.9L310.3 80.6L311.3 81.4ZM310.3 218.9L309.9 218.1L309.9 79.8L310.3 80.6Z\"/><path class=\"iso-top\" d=\"M317.6 81.7L316 82.1L314.3 82.1L312.6 81.9L311.3 81.4L310.3 80.6L309.9 79.8L310.1 78.9L310.9 78.1L312.2 77.5L313.8 77.2L315.5 77.2L317.2 77.4L318.6 77.9L319.5 78.7L319.9 79.5L319.7 80.4L318.9 81.2Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M319.9 79.5L319.7 80.4L318.9 81.2L317.6 81.7L316 82.1L314.3 82.1L312.6 81.9L311.3 81.4L310.3 80.6L309.9 79.8\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M319.9 79.5L319.4 80.3L318.6 81L317.4 81.6L316 81.9L314.4 81.9L312.8 81.7L311.5 81.2L310.6 80.6L309.9 79.8\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M309.9 79.8L310.1 78.9L310.9 78.1L312.2 77.5L313.8 77.2L315.5 77.2L317.2 77.4L318.6 77.9L319.5 78.7L319.9 79.5M319.9 217.8L319.7 218.7L318.9 219.4L317.6 220L316 220.4L314.3 220.4L312.6 220.2L311.3 219.6L310.3 218.9L309.9 218.1M309.9 79.8L309.9 218.1M319.9 79.5L319.9 217.8\"/></g><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M350.4 110.9L350.6 110.1L351.4 109.3L352.6 108.7L354.2 108.3L356 108.3L357.6 108.6L359 109.1L360 109.8L360.4 110.7L360.4 248.9L360.2 249.8L359.4 250.6L358.1 251.2L356.5 251.5L354.8 251.6L353.1 251.3L351.7 250.8L350.8 250L350.4 249.2Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M360.4 248.9L360.2 249.8L360.2 111.5L360.4 110.7ZM360.2 249.8L359.4 250.6L359.4 112.3L360.2 111.5ZM359.4 250.6L358.1 251.2L358.1 112.9L359.4 112.3Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M358.1 251.2L356.5 251.5L356.5 113.2L358.1 112.9ZM356.5 251.5L354.8 251.6L354.8 113.3L356.5 113.2Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M354.8 251.6L353.1 251.3L353.1 113L354.8 113.3Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M353.1 251.3L351.7 250.8L351.7 112.5L353.1 113ZM351.7 250.8L350.8 250L350.8 111.8L351.7 112.5ZM350.8 250L350.4 249.2L350.4 110.9L350.8 111.8Z\"/><path class=\"iso-top\" d=\"M358.1 112.9L356.5 113.2L354.8 113.3L353.1 113L351.7 112.5L350.8 111.8L350.4 110.9L350.6 110.1L351.4 109.3L352.6 108.7L354.2 108.3L356 108.3L357.6 108.6L359 109.1L360 109.8L360.4 110.7L360.2 111.5L359.4 112.3Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M360.4 110.7L360.2 111.5L359.4 112.3L358.1 112.9L356.5 113.2L354.8 113.3L353.1 113L351.7 112.5L350.8 111.8L350.4 110.9\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M360.4 110.7L359.8 111.5L359.1 112.2L357.9 112.7L356.4 113L354.8 113.1L353.3 112.9L352 112.4L351.1 111.7L350.4 110.9\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M350.4 110.9L350.6 110.1L351.4 109.3L352.6 108.7L354.2 108.3L356 108.3L357.6 108.6L359 109.1L360 109.8L360.4 110.7M360.4 248.9L360.2 249.8L359.4 250.6L358.1 251.2L356.5 251.5L354.8 251.6L353.1 251.3L351.7 250.8L350.8 250L350.4 249.2M350.4 110.9L350.4 249.2M360.4 110.7L360.4 248.9\"/></g><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M390.8 142.1L391 141.2L391.8 140.4L393.1 139.8L394.7 139.5L396.4 139.4L398.1 139.7L399.5 140.2L400.4 140.9L400.8 141.8L400.8 280.1L400.6 280.9L399.8 281.7L398.5 282.3L396.9 282.6L395.2 282.7L393.5 282.4L392.1 281.9L391.2 281.2L390.8 280.3Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M400.8 280.1L400.6 280.9L400.6 142.7L400.8 141.8ZM400.6 280.9L399.8 281.7L399.8 143.4L400.6 142.7ZM399.8 281.7L398.5 282.3L398.5 144L399.8 143.4Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M398.5 282.3L396.9 282.6L396.9 144.4L398.5 144ZM396.9 282.6L395.2 282.7L395.2 144.4L396.9 144.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M395.2 282.7L393.5 282.4L393.5 144.2L395.2 144.4Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M393.5 282.4L392.1 281.9L392.1 143.6L393.5 144.2ZM392.1 281.9L391.2 281.2L391.2 142.9L392.1 143.6ZM391.2 281.2L390.8 280.3L390.8 142.1L391.2 142.9Z\"/><path class=\"iso-top\" d=\"M398.5 144L396.9 144.4L395.2 144.4L393.5 144.2L392.1 143.6L391.2 142.9L390.8 142.1L391 141.2L391.8 140.4L393.1 139.8L394.7 139.5L396.4 139.4L398.1 139.7L399.5 140.2L400.4 140.9L400.8 141.8L400.6 142.7L399.8 143.4Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M400.8 141.8L400.6 142.7L399.8 143.4L398.5 144L396.9 144.4L395.2 144.4L393.5 144.2L392.1 143.6L391.2 142.9L390.8 142.1\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M400.8 141.8L400.3 142.6L399.5 143.3L398.3 143.9L396.9 144.2L395.2 144.2L393.7 144L392.4 143.5L391.5 142.8L390.8 142.1\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M390.8 142.1L391 141.2L391.8 140.4L393.1 139.8L394.7 139.5L396.4 139.4L398.1 139.7L399.5 140.2L400.4 140.9L400.8 141.8M400.8 280.1L400.6 280.9L399.8 281.7L398.5 282.3L396.9 282.6L395.2 282.7L393.5 282.4L392.1 281.9L391.2 281.2L390.8 280.3M390.8 142.1L390.8 280.3M400.8 141.8L400.8 280.1\"/></g><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M431.3 173.2L431.5 172.3L432.3 171.6L433.5 171L435.1 170.6L436.9 170.6L438.5 170.8L439.9 171.4L440.9 172.1L441.3 172.9L441.3 311.2L441.1 312.1L440.3 312.9L439 313.4L437.4 313.8L435.6 313.8L434 313.6L432.6 313.1L431.6 312.3L431.3 311.5Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M441.3 311.2L441.1 312.1L441.1 173.8L441.3 172.9ZM441.1 312.1L440.3 312.9L440.3 174.6L441.1 173.8ZM440.3 312.9L439 313.4L439 175.2L440.3 174.6Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M439 313.4L437.4 313.8L437.4 175.5L439 175.2ZM437.4 313.8L435.6 313.8L435.6 175.6L437.4 175.5Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M435.6 313.8L434 313.6L434 175.3L435.6 175.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M434 313.6L432.6 313.1L432.6 174.8L434 175.3ZM432.6 313.1L431.6 312.3L431.6 174L432.6 174.8ZM431.6 312.3L431.3 311.5L431.3 173.2L431.6 174Z\"/><path class=\"iso-top\" d=\"M439 175.2L437.4 175.5L435.6 175.6L434 175.3L432.6 174.8L431.6 174L431.3 173.2L431.5 172.3L432.3 171.6L433.5 171L435.1 170.6L436.9 170.6L438.5 170.8L439.9 171.4L440.9 172.1L441.3 172.9L441.1 173.8L440.3 174.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M441.3 172.9L441.1 173.8L440.3 174.6L439 175.2L437.4 175.5L435.6 175.6L434 175.3L432.6 174.8L431.6 174L431.3 173.2\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M441.3 172.9L440.7 173.7L440 174.5L438.8 175L437.3 175.3L435.7 175.4L434.2 175.1L432.9 174.7L432 174L431.3 173.2\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M431.3 173.2L431.5 172.3L432.3 171.6L433.5 171L435.1 170.6L436.9 170.6L438.5 170.8L439.9 171.4L440.9 172.1L441.3 172.9M441.3 311.2L441.1 312.1L440.3 312.9L439 313.4L437.4 313.8L435.6 313.8L434 313.6L432.6 313.1L431.6 312.3L431.3 311.5M431.3 173.2L431.3 311.5M441.3 172.9L441.3 311.2\"/></g><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M471.7 204.3L471.9 203.5L472.7 202.7L474 202.1L475.6 201.8L477.3 201.7L479 202L480.4 202.5L481.3 203.2L481.7 204.1L481.7 342.4L481.5 343.2L480.7 344L479.4 344.6L477.8 344.9L476.1 345L474.4 344.7L473 344.2L472.1 343.5L471.7 342.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M481.7 342.4L481.5 343.2L481.5 204.9L481.7 204.1ZM481.5 343.2L480.7 344L480.7 205.7L481.5 204.9ZM480.7 344L479.4 344.6L479.4 206.3L480.7 205.7Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M479.4 344.6L477.8 344.9L477.8 206.7L479.4 206.3ZM477.8 344.9L476.1 345L476.1 206.7L477.8 206.7Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M476.1 345L474.4 344.7L474.4 206.4L476.1 206.7Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M474.4 344.7L473 344.2L473 205.9L474.4 206.4ZM473 344.2L472.1 343.5L472.1 205.2L473 205.9ZM472.1 343.5L471.7 342.6L471.7 204.3L472.1 205.2Z\"/><path class=\"iso-top\" d=\"M479.4 206.3L477.8 206.7L476.1 206.7L474.4 206.4L473 205.9L472.1 205.2L471.7 204.3L471.9 203.5L472.7 202.7L474 202.1L475.6 201.8L477.3 201.7L479 202L480.4 202.5L481.3 203.2L481.7 204.1L481.5 204.9L480.7 205.7Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M481.7 204.1L481.5 204.9L480.7 205.7L479.4 206.3L477.8 206.7L476.1 206.7L474.4 206.4L473 205.9L472.1 205.2L471.7 204.3\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M481.7 204.1L481.1 204.9L480.4 205.6L479.2 206.2L477.8 206.5L476.1 206.5L474.6 206.3L473.3 205.8L472.4 205.1L471.7 204.3\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M471.7 204.3L471.9 203.5L472.7 202.7L474 202.1L475.6 201.8L477.3 201.7L479 202L480.4 202.5L481.3 203.2L481.7 204.1M481.7 342.4L481.5 343.2L480.7 344L479.4 344.6L477.8 344.9L476.1 345L474.4 344.7L473 344.2L472.1 343.5L471.7 342.6M471.7 204.3L471.7 342.6M481.7 204.1L481.7 342.4\"/></g></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M261.7 48.1L262 47.4L262.9 46.8L305 33.2L306.3 33L307.8 33.1L308.8 33.6L520.2 196.3L520.6 197L520.6 211.5L520.3 212.2L519.3 212.7L477.3 226.4L475.9 226.6L474.5 226.4L473.5 226L262.1 63.2L261.7 62.6Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M520.6 211.5L520.3 212.2L520.3 197.7L520.6 197ZM520.3 212.2L519.3 212.7L519.3 198.2L520.3 197.7ZM519.3 212.7L477.3 226.4L477.3 211.9L519.3 198.2Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M477.3 226.4L475.9 226.6L475.9 212.1L477.3 211.9Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M475.9 226.6L474.5 226.4L474.5 212L475.9 212.1Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M474.5 226.4L473.5 226L473.5 211.5L474.5 212ZM473.5 226L262.1 63.2L262.1 48.8L473.5 211.5ZM262.1 63.2L261.7 62.6L261.7 48.1L262.1 48.8Z\"/><path class=\"iso-top\" d=\"M520.2 196.3L520.6 197L520.3 197.7L519.3 198.2L477.3 211.9L475.9 212.1L474.5 212L473.5 211.5L262.1 48.8L261.7 48.1L262 47.4L262.9 46.8L305 33.2L306.3 33L307.8 33.1L308.8 33.6Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M520.6 197L520.3 197.7L519.3 198.2L477.3 211.9L475.9 212.1L474.5 212L473.5 211.5L262.1 48.8L261.7 48.1\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M520.6 197L519.5 197.5L518.7 197.9L476.9 211.5L475.9 211.7L474.9 211.6L474.2 211.2L263 48.6L261.7 48.1\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M261.7 48.1L262 47.4L262.9 46.8L305 33.2L306.3 33L307.8 33.1L308.8 33.6L520.2 196.3L520.6 197M520.6 211.5L520.3 212.2L519.3 212.7L477.3 226.4L475.9 226.6L474.5 226.4L473.5 226L262.1 63.2L261.7 62.6M520.6 197L520.6 211.5M261.7 48.1L261.7 62.6\"/></g><g class=\"iso-dots\" data-tone=\"hi\"><circle cx=\"276.8\" cy=\"67.3\" r=\"0.5\"/><circle cx=\"307.1\" cy=\"90.6\" r=\"0.5\"/><circle cx=\"337.4\" cy=\"114\" r=\"0.5\"/><circle cx=\"367.8\" cy=\"137.4\" r=\"0.5\"/><circle cx=\"398.1\" cy=\"160.7\" r=\"0.5\"/><circle cx=\"428.5\" cy=\"184.1\" r=\"0.5\"/><circle cx=\"458.8\" cy=\"207.4\" r=\"0.5\"/></g><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M468 221.4L468.3 220.7L469.2 220.1L511.3 206.5L512.6 206.3L514 206.4L515.1 206.9L520.2 210.8L520.6 211.5L520.6 362.6L520.3 363.3L519.3 363.9L477.3 377.5L475.9 377.7L474.5 377.6L473.5 377.1L468.4 373.2L468 372.5Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M520.6 362.6L520.3 363.3L520.3 212.2L520.6 211.5ZM520.3 363.3L519.3 363.9L519.3 212.7L520.3 212.2ZM519.3 363.9L477.3 377.5L477.3 226.4L519.3 212.7Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M477.3 377.5L475.9 377.7L475.9 226.6L477.3 226.4Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M475.9 377.7L474.5 377.6L474.5 226.4L475.9 226.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M474.5 377.6L473.5 377.1L473.5 226L474.5 226.4ZM473.5 377.1L468.4 373.2L468.4 222.1L473.5 226ZM468.4 373.2L468 372.5L468 221.4L468.4 222.1Z\"/><path class=\"iso-top\" d=\"M520.2 210.8L520.6 211.5L520.3 212.2L519.3 212.7L477.3 226.4L475.9 226.6L474.5 226.4L473.5 226L468.4 222.1L468 221.4L468.3 220.7L469.2 220.1L511.3 206.5L512.6 206.3L514 206.4L515.1 206.9Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M520.6 211.5L520.3 212.2L519.3 212.7L477.3 226.4L475.9 226.6L474.5 226.4L473.5 226L468.4 222.1L468 221.4\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M520.6 211.5L519.5 212L518.7 212.4L476.9 225.9L475.9 226.1L474.9 226L474.2 225.7L469.2 221.9L468 221.4\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M468 221.4L468.3 220.7L469.2 220.1L511.3 206.5L512.6 206.3L514 206.4L515.1 206.9L520.2 210.8L520.6 211.5M520.6 362.6L520.3 363.3L519.3 363.9L477.3 377.5L475.9 377.7L474.5 377.6L473.5 377.1L468.4 373.2L468 372.5M520.6 211.5L520.6 362.6M468 221.4L468 372.5\"/></g><g data-move><g class=\"iso-solid\" data-lit=\"\"><path class=\"iso-fill\" d=\"M275.1 71.1L275.3 70.6L275.9 70.3L277.5 69.8L278.4 69.6L279.3 69.7L280.1 70L474.2 219.5L474.5 220L474.5 364.7L474.3 365.2L473.7 365.5L472.1 366L471.2 366.2L470.2 366.1L469.5 365.7L275.4 216.3L275.1 215.8Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M474.5 364.7L474.3 365.2L474.3 220.4L474.5 220ZM474.3 365.2L473.7 365.5L473.7 220.8L474.3 220.4ZM473.7 365.5L472.1 366L472.1 221.3L473.7 220.8Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M472.1 366L471.2 366.2L471.2 221.5L472.1 221.3Z\"/><path class=\"iso-shade\" data-shade=\"2\" d=\"M471.2 366.2L470.2 366.1L470.2 221.4L471.2 221.5Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M470.2 366.1L469.5 365.7L469.5 221L470.2 221.4ZM469.5 365.7L275.4 216.3L275.4 71.6L469.5 221ZM275.4 216.3L275.1 215.8L275.1 71.1L275.4 71.6Z\"/><path class=\"iso-top\" d=\"M474.2 219.5L474.5 220L474.3 220.4L473.7 220.8L472.1 221.3L471.2 221.5L470.2 221.4L469.5 221L275.4 71.6L275.1 71.1L275.3 70.6L275.9 70.3L277.5 69.8L278.4 69.6L279.3 69.7L280.1 70Z\"/><path class=\"iso-line iso-crease\" data-tone=\"faint\" d=\"M474.5 220L474.3 220.4L473.7 220.8L472.1 221.3L471.2 221.5L470.2 221.4L469.5 221L275.4 71.6L275.1 71.1\"/><path class=\"iso-line iso-bevel\" data-tone=\"faint\" d=\"M474.5 220L473.6 220.3L473.2 220.5L471.8 221L471.1 221.1L470.6 221L470.1 220.8L276.1 71.4L275.1 71.1\"/><path class=\"iso-line iso-edge\" data-tone=\"hi\" d=\"M275.1 71.1L275.3 70.6L275.9 70.3L277.5 69.8L278.4 69.6L279.3 69.7L280.1 70L474.2 219.5L474.5 220M474.5 364.7L474.3 365.2L473.7 365.5L472.1 366L471.2 366.2L470.2 366.1L469.5 365.7L275.4 216.3L275.1 215.8M474.5 220L474.5 364.7M275.1 71.1L275.1 215.8\"/></g><g class=\"ca-red\"><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M273.5 183.7L273.7 183.5L273.9 183.5L274.3 183.4L274.7 183.6L470.2 334.1L470.3 334.3L470.3 356.9L470.1 357L469.9 357.1L469.5 357.1L469.1 357L273.6 206.4L273.5 206.2Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M470.3 356.9L470.1 357L470.1 334.5L470.3 334.3ZM470.1 357L469.9 357.1L469.9 334.6L470.1 334.5Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M469.9 357.1L469.5 357.1L469.5 334.6L469.9 334.6Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M469.5 357.1L469.1 357L469.1 334.5L469.5 334.6ZM469.1 357L273.6 206.4L273.6 183.9L469.1 334.5ZM273.6 206.4L273.5 206.2L273.5 183.7L273.6 183.9Z\"/><path class=\"iso-top\" d=\"M470.2 334.1L470.3 334.3L470.1 334.5L469.9 334.6L469.5 334.6L469.1 334.5L273.6 183.9L273.5 183.7L273.7 183.5L273.9 183.5L274.3 183.4L274.7 183.6Z\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M273.5 183.7L273.7 183.5L273.9 183.5L274.3 183.4L274.7 183.6L470.2 334.1L470.3 334.3M470.3 356.9L470.1 357L469.9 357.1L469.5 357.1L469.1 357L273.6 206.4L273.5 206.2M470.3 334.3L470.3 356.9M273.5 183.7L273.5 206.2\"/></g></g><g class=\"ca-blue\"><g class=\"iso-solid\"><path class=\"iso-fill\" d=\"M273.5 84L273.7 83.8L273.9 83.8L274.3 83.8L274.7 83.9L355 145.7L355 145.9L355 239.2L354.8 239.3L354.6 239.4L354.2 239.4L353.9 239.3L273.6 177.5L273.5 177.3Z\"/><path class=\"iso-shade\" data-shade=\"0\" d=\"M355 239.2L354.8 239.3L354.8 146.1L355 145.9ZM354.8 239.3L354.6 239.4L354.6 146.1L354.8 146.1Z\"/><path class=\"iso-shade\" data-shade=\"1\" d=\"M354.6 239.4L354.2 239.4L354.2 146.2L354.6 146.1Z\"/><path class=\"iso-shade\" data-shade=\"3\" d=\"M354.2 239.4L353.9 239.3L353.9 146L354.2 146.2ZM353.9 239.3L273.6 177.5L273.6 84.2L353.9 146ZM273.6 177.5L273.5 177.3L273.5 84L273.6 84.2Z\"/><path class=\"iso-top\" d=\"M355 145.7L355 145.9L354.8 146.1L354.6 146.1L354.2 146.2L353.9 146L273.6 84.2L273.5 84L273.7 83.8L273.9 83.8L274.3 83.8L274.7 83.9Z\"/><path class=\"iso-line iso-edge\" data-tone=\"mid\" d=\"M273.5 84L273.7 83.8L273.9 83.8L274.3 83.8L274.7 83.9L355 145.7L355 145.9M355 239.2L354.8 239.3L354.6 239.4L354.2 239.4L353.9 239.3L273.6 177.5L273.5 177.3M355 145.9L355 239.2M273.5 84L273.5 177.3\"/></g></g><path class=\"iso-line\" data-tone=\"hi\" data-free=\"\" d=\"M280.4 105.5L343.1 153.8\"/><path class=\"iso-line\" data-tone=\"hi\" data-free=\"\" d=\"M280.4 121.6L328.9 159\"/><path class=\"iso-line\" data-tone=\"hi\" data-free=\"\" d=\"M280.4 137.7L335 179.7\"/><path class=\"iso-line\" data-tone=\"mid\" data-free=\"\" d=\"M365.3 164.5L460.4 237.7\"/><path class=\"iso-line\" data-tone=\"lo\" data-free=\"\" d=\"M365.3 180.6L442.2 239.7\"/><path class=\"iso-line\" data-tone=\"lo\" data-free=\"\" d=\"M365.3 196.6L450.2 262\"/><path class=\"iso-line\" data-tone=\"lo\" data-free=\"\" d=\"M365.3 212.7L423.9 257.9\"/><path class=\"ca-veil\" d=\"M273.1 215.9L469.3 366.9L469.3 222.2L273.1 71.2Z\"/></g></svg>";
const PERIOD = 9.2;
const script = (t) => {
  if (t < 0.8) return [0, 0];
  if (t < 2.0) return [1, 0];
  if (t < 4.6) return [1, 1];
  if (t < 5.8) return [0, 1];
  if (t < 8.4) return [0, 1];
  return [0, 0];
};
function mount(stage, idx) {
  const holder = stage.querySelector("[data-hero-svg]");
  holder.innerHTML = SVG.split("ca-glow-g").join("ca-glow-g" + idx);
  const svg = holder.querySelector("svg");
  const mover = svg.querySelector("[data-move]");
  const readout = (stage.closest(".fig") || document).querySelector("[data-hero-readout]");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let open = 0, on = still.matches ? 1 : 0, tOpen = 0, tOn = still.matches ? 1 : 0, clock = idx * 2.3, touring = !still.matches, held = false, last = 0, frame = 0, visible = false, idle = 0;
  function draw() {
    mover.setAttribute("transform", translateAlong(P, [0, SLIDE * open, 0]));
    stage.style.setProperty("--on", on.toFixed(3));
    const text = open > 0.45 ? "Les tubes d'éclairage" : (on > 0.5 ? "L'affiche, éclairée" : "L'affiche imprimée");
    if (readout && readout.textContent !== text) readout.textContent = text;
  }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    if (touring) { clock += dt; [tOpen, tOn] = script(clock % PERIOD); }
    else if (held) { tOpen = 1; tOn = 1; } else { tOpen = 0; tOn = 1; }
    if (still.matches) { open = tOpen; on = tOn; }
    else {
      open += (tOpen - open) * (1 - Math.exp(-dt / 0.16));
      on += (tOn - on) * (1 - Math.exp(-dt / (tOn > on ? 0.12 : 0.3)));
      if (Math.abs(tOpen - open) < 0.002) open = tOpen;
      if (Math.abs(tOn - on) < 0.002) on = tOn;
    }
    draw();
    const settled = !touring && open === tOpen && on === tOn;
    frame = visible && !settled ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
  const press = (down) => { touring = false; held = down; clearTimeout(idle); if (!down) idle = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 5000); run(); };
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
  stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture && stage.setPointerCapture(e.pointerId); press(true); });
  stage.addEventListener("pointerup", () => press(false));
  stage.addEventListener("pointercancel", () => press(false));
  stage.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) press(true); } });
  stage.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") press(false); });
  draw();
}
document.querySelectorAll("[data-hero-stage]").forEach(mount);

})();
