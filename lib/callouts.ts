import { Vector3, type Camera, type Object3D } from "three";
import { PARTS, type PartId } from "./crane-data";

type Point = { x: number; y: number };
// Preferred screen-space directions keep the numbers clear of the wordmarks.
// Resolve collisions in screen space as the arm folds or the camera turns.
const directions: Record<PartId, number> = {
  base: 219,
  column: 201,
  main: 218,
  knuckle: -52,
  extensions: 32,
};
const candidates = [0, -30, 30, -60, 60, -90, 90, -120, 120, -150, 150, 180];
const v = new Vector3();
export function layoutCallouts(
  markers: Record<PartId, Object3D>,
  buttons: Record<string, HTMLButtonElement | null>,
  camera: Camera,
  width: number,
  height: number,
  fullWidth: number,
  visible: boolean,
  selected: PartId | null,
) {
  const small = width < 620 || height < 500;
  const radius = small ? 14 : 17;
  const length = Math.min(height * (small ? 0.13 : 0.112), width * 0.115, 87);
  const gap = radius + 5;
  const placed: Point[] = [];
  const anchors = PARTS.map(({ id }) => {
    markers[id].getWorldPosition(v).project(camera);
    return { x: ((v.x + 1) * fullWidth) / 2, y: ((1 - v.y) * height) / 2, z: v.z, id };
  });
  // Give the selected part first choice when markers are close together.
  if (selected) anchors.sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
  for (const { x, y, z, id } of anchors) {
    const b = buttons[id];
    if (!b) continue;
    if (!visible || z > 1 || z < -1 || x < 2 || y < 2 || x > width - 2 || y > height - 2) {
      b.style.visibility = "hidden";
      continue;
    }
    let best: Point | undefined;
    outer: for (const scale of [1, 1.52, 0.68, 2]) {
      for (const delta of candidates) {
        const a =
          ((((small || width < 740) && id === "extensions" ? 136 : directions[id]) + delta) * Math.PI) / 180;
        const cx = x + Math.cos(a) * length * scale;
        const cy = y + Math.sin(a) * length * scale;
        if (cx < gap || cx > width - gap || cy < gap || cy > height - gap) continue;
        if (cy < (small ? 85 : 150) && cx < (small ? 158 : 310)) continue;
        if (
          cx > width - (small ? 62 : 86) &&
          (cy < (small ? 68 : 98) || Math.abs(cy - height / 2) < (small ? 77 : 100))
        )
          continue;
        if (cy > height - (small ? 58 : 94) && Math.abs(cx - width / 2) < (small ? 160 : 196)) continue;
        if (cy > height - (small ? 72 : 120) && cx < (small ? 66 : 120)) continue;
        if (placed.some((p) => Math.hypot(p.x - cx, p.y - cy) < 2 * gap)) continue;
        if (anchors.some((p) => Math.hypot(p.x - cx, p.y - cy) < radius * 1.62)) continue;
        best = { x: cx, y: cy };
        break outer;
      }
    }
    b.style.visibility = best ? "visible" : "hidden";
    if (!best) continue;
    placed.push(best);
    b.style.transform = `translate3d(${best.x}px,${best.y}px,0) translate(-50%,-50%)`;
    const leader = b.firstElementChild as HTMLElement;
    leader.style.width = `${Math.hypot(x - best.x, y - best.y)}px`;
    leader.style.transform = `rotate(${Math.atan2(y - best.y, x - best.x)}rad)`;
  }
}
