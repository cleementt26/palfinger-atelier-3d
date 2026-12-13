import { Quaternion, Vector3, type Camera } from "three";

function node<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  name: K,
  attrs: Record<string, string | number>,
) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  parent.appendChild(el);
  return el;
}

/** Project the world axes into a fixed-size, non-interactive corner of the viewport. */
export function createOrientation(host: HTMLDivElement) {
  host.replaceChildren();
  const svg = node(host, "svg", {
    viewBox: "-48 -48 96 96",
    width: "100%",
    height: "100%",
    "aria-hidden": "true",
    "pointer-events": "none",
  });
  svg.style.display = "block";
  const back = node(svg, "g", { opacity: 0.48, "stroke-width": 1.8 });
  const front = node(svg, "g", { "stroke-width": 2.8 });
  node(svg, "circle", { r: 4, fill: "#46505b", stroke: "white", "stroke-width": 1.4 });
  const axes = ["#d5363d", "#168158", "#226bcd"].map((color, i) => {
    const tail = node(back, "g", { stroke: color });
    const dash = node(tail, "line", { "stroke-dasharray": "3 3" });
    const end = node(tail, "circle", { r: 2.8, fill: "white" });
    const line = node(front, "line", { stroke: color });
    const head = node(svg, "g", {});
    node(head, "circle", { r: 10.4, fill: color, stroke: "white", "stroke-width": 1.5 });
    node(head, "text", {
      fill: "white",
      "font-family": "Arial, sans-serif",
      "font-size": 14,
      "font-weight": 700,
      "text-anchor": "middle",
      y: 5,
    }).textContent = "XYZ"[i];
    return { dash, end, line, head, point: new Vector3() };
  });

  const inverse = new Quaternion();
  return (camera: Camera) => {
    camera.getWorldQuaternion(inverse).invert();
    axes.forEach(({ point, dash, end }, i) => {
      point.set(0, 0, 0).setComponent(i, 1).applyQuaternion(inverse).multiplyScalar(36);
      point.y *= -1; // SVG y increases downward.
      dash.setAttribute("x2", String(-point.x));
      dash.setAttribute("y2", String(-point.y));
      end.setAttribute("cx", String(-point.x));
      end.setAttribute("cy", String(-point.y));
    });

    // At grazing angles two projected heads can coincide. Separate only the
    // labels and their leaders, leaving the rear axes at their exact positions.
    for (let i = 0; i < axes.length; i++) {
      for (let j = i + 1; j < axes.length; j++) {
        const a = axes[i].point,
          b = axes[j].point;
        const dx = a.x - b.x,
          dy = a.y - b.y,
          d = Math.hypot(dx, dy);
        if (d >= 22) continue;
        const x = d ? ((11 - d / 2) * dx) / d : 0;
        const y = d ? ((11 - d / 2) * dy) / d : 11;
        a.x += x;
        a.y += y;
        b.x -= x;
        b.y -= y;
      }
    }
    for (const { line, head, point } of axes) {
      line.setAttribute("x2", String(point.x));
      line.setAttribute("y2", String(point.y));
      head.setAttribute("transform", `translate(${point.x} ${point.y})`);
    }
  };
}
