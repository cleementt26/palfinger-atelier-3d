"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SVGRenderer } from "three/examples/jsm/renderers/SVGRenderer.js";
import { createOrientation } from "@/lib/orientation";
import { workshopFloor } from "@/lib/workshop-floor";
import { layoutCallouts } from "@/lib/callouts";
import { createCrane } from "@/lib/crane-model";
import { PARTS, type CranePose, type PartId } from "@/lib/crane-data";
import { CraneMotion, measurements, smoother, type JointPose } from "@/lib/crane-kinematics";
import { LoaderCircle, RotateCcw } from "lucide-react";

export type ViewName = "perspective" | "side" | "top" | "joint";
export type ViewerHandle = {
  view: (name: ViewName) => void;
  zoom: (direction: 1 | -1) => void;
  clearTrail: () => void;
};
export type Telemetry = {
  pose: JointPose;
  progress: number;
  limited: boolean;
  returning: boolean;
  measurements: ReturnType<typeof measurements>;
};
type Props = {
  pose: CranePose;
  selected: PartId | null;
  labels: boolean;
  autoRotate: boolean;
  mechanism: boolean;
  trace: boolean;
  playing: boolean;
  paused: boolean;
  direction: 1 | -1;
  speed: number;
  onSelect: (id: PartId) => void;
  onOrbit: () => void;
  onReady: () => void;
  onTelemetry: (value: Telemetry) => void;
  onPlaybackEnd: (progress: number) => void;
};

const Viewer = forwardRef<ViewerHandle, Props>(function Viewer(props, ref) {
  const container = useRef<HTMLDivElement>(null);
  const compass = useRef<HTMLDivElement>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = useRef(props);
  current.current = props;
  const api = useRef<ViewerHandle>({ view: () => {}, zoom: () => {}, clearTrail: () => {} });
  const [ready, setReady] = useState(false),
    [failure, setFailure] = useState(false),
    [retry, setRetry] = useState(0),
    [compatible, setCompatible] = useState(false);
  useImperativeHandle(
    ref,
    () => ({
      view: (n) => api.current.view(n),
      zoom: (n) => api.current.zoom(n),
      clearTrail: () => api.current.clearTrail(),
    }),
    [],
  );

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    const orient = createOrientation(compass.current!);
    let alive = true,
      raf = 0,
      renderer: THREE.WebGLRenderer | SVGRenderer | undefined;
    let cleanup = () => {};
    setFailure(false);
    setReady(false);
    try {
      let gpu: THREE.WebGLRenderer | undefined;
      try {
        gpu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
        renderer = gpu;
      } catch {
        renderer = new SVGRenderer();
        renderer.setQuality("high");
        renderer.setPrecision(2);
      }
      const software = !gpu;
      setCompatible(software);
      const compactDevice = window.matchMedia("(pointer: coarse)").matches;
      if (gpu) {
        gpu.setPixelRatio(Math.min(Math.max(1.25, window.devicePixelRatio), 2));
        gpu.setClearColor(0xf3f5f7, 0);
        gpu.outputColorSpace = THREE.SRGBColorSpace;
        gpu.toneMapping = THREE.NeutralToneMapping;
        gpu.toneMappingExposure = 0.92;
        gpu.shadowMap.enabled = true;
        gpu.shadowMap.type = THREE.PCFShadowMap;
        gpu.shadowMap.autoUpdate = false;
      } else (renderer as SVGRenderer).setClearColor(new THREE.Color(0xf0f2f4), 1);
      const canvas = renderer.domElement;
      canvas.setAttribute("tabindex", "0");
      canvas.setAttribute(
        "aria-label",
        "Grue Palfinger en 3D. Glissez pour tourner et utilisez les boutons pour changer de vue ou zoomer.",
      );
      host.insertBefore(canvas, host.firstChild);
      const scene = new THREE.Scene();
      if (software) scene.background = new THREE.Color(0xf0f2f4);
      const camera = new THREE.OrthographicCamera(-10, 10, 8, -8, 0.1, 150);
      const initialView = new THREE.Vector3(12, 7.7, 20);
      camera.position.copy(initialView);
      const controls = new OrbitControls(camera, canvas as HTMLElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.09;
      controls.enablePan = true;
      controls.minPolarAngle = 0.04;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minZoom = 0.35;
      controls.maxZoom = 4;
      controls.autoRotateSpeed = 0.7;
      controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      controls.listenToKeyEvents(canvas as HTMLElement);
      let environment: THREE.WebGLRenderTarget | undefined;
      if (gpu) {
        const room = new RoomEnvironment();
        const pmrem = new THREE.PMREMGenerator(gpu);
        environment = pmrem.fromScene(room, 0.035);
        scene.environment = environment.texture;
        scene.environmentIntensity = 0.58;
        scene.environmentRotation.y = 0.35;
        room.dispose();
        pmrem.dispose();
      }
      // A soft studio environment supplies metal reflections; directional light
      // keeps the boom's facets and the separation between nested sections legible.
      if (gpu) scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x5a666e, 0.72));
      // SVGRenderer reads the ambient color directly and ignores its intensity.
      if (software) scene.add(new THREE.AmbientLight(new THREE.Color().setRGB(0.24, 0.26, 0.29), 1));
      const key = new THREE.DirectionalLight(0xfff5e8, software ? 0.9 : 2.55);
      key.position.set(-8, 24, 9);
      key.castShadow = !!gpu;
      const shadowSize = compactDevice ? 1024 : 2048;
      key.shadow.mapSize.set(shadowSize, shadowSize);
      Object.assign(key.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.5, far: 75 });
      key.shadow.bias = -0.00012;
      key.shadow.normalBias = 0.018;
      key.shadow.radius = 4;
      key.shadow.intensity = 0.85;
      scene.add(key, key.target);
      const rim = new THREE.DirectionalLight(0xd8e6ff, software ? 0.28 : 1.65);
      rim.position.set(5, 10, -12);
      scene.add(rim);
      const fill = new THREE.DirectionalLight(0xf3f7ff, software ? 0.15 : 0.45);
      fill.position.set(12, 5, 6);
      scene.add(fill);
      const floorY = -0.025;
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(200, 200),
        new THREE.ShadowMaterial({ opacity: 0.16, color: 0x1b2532, depthWrite: false }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = floorY;
      floor.receiveShadow = true;
      floor.renderOrder = -2;
      const markings = workshopFloor(floorY + 0.002);
      if (gpu) scene.add(floor, markings);
      const grid = new THREE.GridHelper(software ? 40 : 80, software ? 40 : 80, 0xb9c4cc, 0xcbd4da);
      grid.position.y = floorY + 0.003;
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = software ? 0.2 : 0.28;
      (grid.material as THREE.Material).depthWrite = false;
      if (software) scene.add(grid);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.32, 4.337, software ? 64 : 128),
        new THREE.MeshBasicMaterial({
          color: 0xb7c2c9,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = floorY + 0.005;
      if (software) scene.add(ring);
      // Fixed pads receive a small contact shadow even when hardware shadows
      // are unavailable. The crane's moving cast shadow is computed separately.
      const contacts = new THREE.Group();
      scene.add(contacts);
      let contactTexture: THREE.DataTexture | undefined;
      if (gpu) {
        const size = 64,
          data = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++)
          for (let x = 0; x < size; x++) {
            const i = (y * size + x) * 4,
              r = Math.hypot(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
            data[i] = data[i + 1] = data[i + 2] = 255;
            data[i + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2);
          }
        contactTexture = new THREE.DataTexture(data, size, size);
        contactTexture.needsUpdate = true;
        const geometry = new THREE.PlaneGeometry(1, 1),
          material = new THREE.MeshBasicMaterial({
            map: contactTexture,
            color: 0x192028,
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
          });
        for (const z of [-3.83, 3.83]) {
          const patch = new THREE.Mesh(geometry, material);
          patch.rotation.x = -Math.PI / 2;
          patch.position.set(0, floorY + 0.008, z);
          patch.scale.set(1.9, 1.9, 1);
          contacts.add(patch);
        }
      } else {
        const geometry = new THREE.CircleGeometry(1, 20),
          material = new THREE.MeshBasicMaterial({
            color: 0x667680,
            transparent: true,
            opacity: 0.07,
            depthWrite: false,
          });
        for (const z of [-3.83, 3.83])
          for (let i = 0; i < 3; i++) {
            const patch = new THREE.Mesh(geometry, material);
            patch.rotation.x = -Math.PI / 2;
            patch.position.set(0, floorY + 0.008 + i * 0.001, z);
            patch.scale.setScalar(0.64 - i * 0.13);
            contacts.add(patch);
          }
      }
      const crane = createCrane(software);
      scene.add(crane.root);
      let autoFit = true,
        visible = true,
        closeup = false,
        needsRender = true,
        lastLabels = false;
      let lastPart: PartId | null = null,
        lastMechanism = false;
      const motion = new CraneMotion(current.current.pose.deployment, current.current.pose.rotation);
      let width = 1,
        height = 1,
        fullWidth = 1;
      let previousPose = "",
        wasPlaying = false,
        playProgress = motion.progress,
        lastTelemetry = 0,
        previousTelemetry = "";
      const trailPoints: THREE.Vector3[] = [];
      const trailGeometry = new THREE.BufferGeometry();
      trailGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(600), 3));
      trailGeometry.setDrawRange(0, 0);
      const trail = new THREE.Line(
        trailGeometry,
        new THREE.LineBasicMaterial({ color: 0xbe8200, transparent: true, opacity: 0.7 }),
      );
      trail.frustumCulled = false;
      scene.add(trail);
      const clearTrail = () => {
        trailPoints.length = 0;
        trailGeometry.setDrawRange(0, 0);
        needsRender = true;
      };
      // Cache the visible rigid geometry once. Each pose only transforms its
      // bounds' corners; fitting never walks the detailed mesh hierarchy.
      // Deforming hoses refresh their own geometry.boundingBox in setPose.
      const boundedMeshes: THREE.Mesh[] = [];
      crane.root.traverseVisible((object) => {
        if (object instanceof THREE.Mesh) {
          if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
          boundedMeshes.push(object);
        }
      });
      const worldCorners = new Float32Array(boundedMeshes.length * 24);
      const corner = new THREE.Vector3(),
        fitMin = new THREE.Vector3(),
        fitMax = new THREE.Vector3(),
        fitCenter = new THREE.Vector3(),
        fitDirection = new THREE.Vector3();
      function cacheBounds() {
        let index = 0;
        for (const mesh of boundedMeshes) {
          const b = mesh.geometry.boundingBox!;
          for (let i = 0; i < 8; i++) {
            corner
              .set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)
              .applyMatrix4(mesh.matrixWorld);
            worldCorners[index++] = corner.x;
            worldCorners[index++] = corner.y;
            worldCorners[index++] = corner.z;
          }
        }
      }
      function updateShadows() {
        if (!gpu) return;
        key.updateMatrixWorld();
        key.target.updateMatrixWorld();
        key.shadow.updateMatrices(key);
        const shadowCamera = key.shadow.camera,
          lightUp = key.position.y / key.position.length();
        fitMin.set(Infinity, Infinity, Infinity);
        fitMax.set(-Infinity, -Infinity, -Infinity);
        let groundDepth = Infinity;
        for (let i = 0; i < worldCorners.length; i += 3) {
          corner.fromArray(worldCorners, i);
          const groundDistance = Math.max(0, corner.y - floorY) / lightUp;
          corner.applyMatrix4(shadowCamera.matrixWorldInverse);
          fitMin.min(corner);
          fitMax.max(corner);
          groundDepth = Math.min(groundDepth, corner.z - groundDistance);
        }
        // Keep the full cast shadow inside the light frustum at every slew and
        // extension. Rounded extents and texel snapping reduce shadow shimmer.
        const spanX = Math.max(4, Math.ceil((fitMax.x - fitMin.x + 1.2) * 2) / 2),
          spanY = Math.max(4, Math.ceil((fitMax.y - fitMin.y + 1.2) * 2) / 2);
        const texelX = spanX / shadowSize,
          texelY = spanY / shadowSize;
        const centerX = Math.round((fitMin.x + fitMax.x) / 2 / texelX) * texelX,
          centerY = Math.round((fitMin.y + fitMax.y) / 2 / texelY) * texelY;
        shadowCamera.left = centerX - spanX / 2;
        shadowCamera.right = centerX + spanX / 2;
        shadowCamera.bottom = centerY - spanY / 2;
        shadowCamera.top = centerY + spanY / 2;
        shadowCamera.near = Math.max(0.5, -fitMax.z - 1);
        shadowCamera.far = Math.max(shadowCamera.near + 1, -groundDepth + 2);
        shadowCamera.updateProjectionMatrix();
        gpu.shadowMap.needsUpdate = true;
      }
      function fit() {
        if (closeup) {
          const id = current.current.selected;
          const target =
            id && id !== "knuckle" ? crane.markers[id].getWorldPosition(new THREE.Vector3()) : crane.focus();
          const delta = target.clone().sub(controls.target);
          controls.target.copy(target);
          camera.position.add(delta);
          const aspect = width / height,
            half = Math.max(1.95, 2.55 / aspect);
          camera.left = -half * aspect;
          camera.right = half * aspect;
          camera.top = half;
          camera.bottom = -half;
          camera.updateProjectionMatrix();
          return;
        }
        camera.lookAt(controls.target);
        camera.updateMatrixWorld();
        fitDirection.subVectors(camera.position, controls.target).normalize();
        fitMin.set(Infinity, Infinity, Infinity);
        fitMax.set(-Infinity, -Infinity, -Infinity);
        for (let i = 0; i < worldCorners.length; i += 3) {
          corner.fromArray(worldCorners, i).applyMatrix4(camera.matrixWorldInverse);
          fitMin.min(corner);
          fitMax.max(corner);
        }
        fitCenter.addVectors(fitMin, fitMax).multiplyScalar(0.5).applyMatrix4(camera.matrixWorld);
        controls.target.copy(fitCenter);
        camera.position.copy(fitCenter).addScaledVector(fitDirection, 30);
        camera.lookAt(fitCenter);
        const aspect = width / height,
          compact = width < 620 || height < 500;
        const insetX = compact ? Math.min(52, width * 0.13) : Math.max(80, width * 0.1);
        const insetY = compact ? Math.max(58, Math.min(66, height * 0.176)) : Math.max(78, height * 0.111);
        const half =
          Math.max(
            ((fitMax.y - fitMin.y) * height) / Math.max(2, height - 2 * insetY),
            ((fitMax.x - fitMin.x) * height) / Math.max(2, width - 2 * insetX),
            1,
          ) / 2;
        camera.left = -half * aspect;
        camera.right = half * aspect;
        camera.top = half;
        camera.bottom = -half;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      }
      cacheBounds();
      updateShadows();
      function resize() {
        const rect = host!.getBoundingClientRect();
        fullWidth = Math.max(1, rect.width);
        width = Math.max(1, host!.parentElement!.clientWidth);
        height = Math.max(1, rect.height);
        camera.setViewOffset(width, height, 0, 0, fullWidth, height);
        if (gpu) gpu.setSize(fullWidth, height, false);
        else (renderer as SVGRenderer).setSize(fullWidth, height);
        fit();
        needsRender = true;
      }
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      observer.observe(host.parentElement!);
      resize();
      const visibility = new IntersectionObserver((e) => (visible = e[0].isIntersecting), {
        rootMargin: "100px",
      });
      visibility.observe(host);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      let flight: ((time: number) => void) | undefined;
      const releaseFrame = () => {
        flight = undefined;
        autoFit = false;
      };
      const cameraTo = (name: ViewName) => {
        controls.autoRotate = false;
        // Flush the preceding orbit's inertia before selecting a standard view.
        controls.enableDamping = false;
        controls.update(0);
        controls.enableDamping = true;
        const origin = controls.target.clone(),
          half = camera.top / camera.zoom;
        const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(origin));
        closeup = name === "joint";
        autoFit = true;
        camera.zoom = 1;
        const axis = new THREE.Vector3(0, 1, 0);
        const direction = closeup
          ? current.current.selected === "base"
            ? new THREE.Vector3(14, 7, 12)
            : new THREE.Vector3(0, 1, 25).applyAxisAngle(axis, THREE.MathUtils.degToRad(motion.pose.rotation))
          : name === "side"
            ? new THREE.Vector3(0, 1, 25)
            : name === "top"
              ? new THREE.Vector3(0, 30, 1.21)
              : initialView;
        const to = new THREE.Spherical().setFromVector3(direction);
        const delta = THREE.MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, 2 * Math.PI) - Math.PI;
        const start = performance.now();
        const duration = software || reduced.matches ? 0 : 410;
        flight = (time) => {
          const t = duration ? smoother((time - start) / duration) : 1;
          camera.position
            .setFromSphericalCoords(30, THREE.MathUtils.lerp(from.phi, to.phi, t), from.theta + delta * t)
            .add(controls.target);
          fit();
          if (t < 1) {
            const offset = origin
              .clone()
              .sub(controls.target)
              .multiplyScalar(1 - t);
            camera.position.add(offset);
            controls.target.add(offset);
            const h = THREE.MathUtils.lerp(half, camera.top, t);
            camera.left = (-h * width) / height;
            camera.right = -camera.left;
            camera.top = h;
            camera.bottom = -h;
            camera.updateProjectionMatrix();
          } else flight = undefined;
          controls.update(0);
          camera.updateMatrixWorld();
          needsRender = true;
        };
        flight(start);
      };
      // Wheel and pinch zoom can finish inside the input event before the next
      // animation tick; their change event must also wake demand rendering.
      controls.addEventListener("change", () => {
        needsRender = true;
      });
      api.current = {
        view: cameraTo,
        zoom(direction) {
          releaseFrame();
          camera.zoom = THREE.MathUtils.clamp(camera.zoom * (direction === 1 ? 1.2 : 1 / 1.2), 0.35, 4);
          camera.updateProjectionMatrix();
          needsRender = true;
        },
        clearTrail,
      };
      const ray = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let down: [number, number] | null = null;
      const pointerDown = (event: Event) => {
        const e = event as PointerEvent;
        down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null;
        if (!down) releaseFrame();
      };
      const pointerMove = (event: Event) => {
        const e = event as PointerEvent;
        if (!down || !e.buttons || Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 6) return;
        down = null;
        releaseFrame();
        current.current.onOrbit();
      };
      const pointerUp = (event: Event) => {
        const e = event as PointerEvent;
        if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
        down = null;
        const r = canvas.getBoundingClientRect();
        pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, (-(e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(pointer, camera);
        const hit = ray.intersectObject(crane.root, true).find((o) => o.object.userData.part);
        if (hit) current.current.onSelect(hit.object.userData.part);
      };
      const contextLost = (e: Event) => {
        e.preventDefault();
        alive = false;
        setFailure(true);
      };
      canvas.addEventListener("pointerdown", pointerDown);
      canvas.addEventListener("pointermove", pointerMove);
      canvas.addEventListener("wheel", releaseFrame);
      canvas.addEventListener("pointerup", pointerUp);
      canvas.addEventListener("webglcontextlost", contextLost);

      let lastRender = 0,
        previousTime = 0;
      function frame(time = 0) {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        const dt = previousTime ? Math.min((time - previousTime) / 1000, 0.1) : 0;
        previousTime = time;
        if (!visible || document.hidden) return;
        const p = current.current;
        if (p.playing && !wasPlaying) playProgress = motion.progress;
        wasPlaying = p.playing;
        if (!p.paused) {
          if (p.playing && !motion.returning)
            playProgress = THREE.MathUtils.clamp(playProgress + p.direction * dt * p.speed * 4, 0, 100);
          motion.step(p.playing ? { ...p.pose, deployment: playProgress } : p.pose, dt, p.speed);
        } else motion.hold();
        if (
          p.playing &&
          !motion.returning &&
          Math.abs(motion.progress - (p.direction === 1 ? 100 : 0)) < 0.005
        ) {
          wasPlaying = false;
          current.current.onPlaybackEnd(p.direction === 1 ? 100 : 0);
        }
        const telemetryKey = [
          ...Object.values(motion.pose).map((x) => x.toFixed(2)),
          motion.progress.toFixed(2),
          motion.limited,
          motion.returning,
        ].join("/");
        if (time - lastTelemetry > 100 && telemetryKey !== previousTelemetry) {
          lastTelemetry = time;
          previousTelemetry = telemetryKey;
          current.current.onTelemetry({
            pose: { ...motion.pose },
            progress: motion.progress,
            limited: motion.limited,
            returning: motion.returning,
            measurements: measurements(motion.pose),
          });
        }
        // Integrate at the animation clock rate, independently of the SVG draw rate.
        if (software && time - lastRender < 65) return;
        lastRender = time;
        const poseKey = Object.values(motion.pose)
          .map((x) => x.toFixed(4))
          .join("/");
        if (poseKey !== previousPose) {
          crane.setPose(motion.pose);
          cacheBounds();
          updateShadows();
          previousPose = poseKey;
          needsRender = true;
          if (autoFit) fit();
          if (p.trace) {
            const tip = crane.tip();
            if (!trailPoints.length || tip.distanceTo(trailPoints.at(-1)!) > 0.035) {
              trailPoints.push(tip);
              if (trailPoints.length > 200) trailPoints.shift();
              const attr = trailGeometry.getAttribute("position");
              trailPoints.forEach((point, i) => attr.setXYZ(i, point.x, point.y, point.z));
              attr.needsUpdate = true;
              trailGeometry.setDrawRange(0, trailPoints.length);
            }
          }
        }
        if (!p.trace && trailPoints.length) clearTrail();
        trail.visible = p.trace;
        if (lastMechanism !== p.mechanism) {
          crane.showMechanism(p.mechanism);
          lastMechanism = p.mechanism;
          needsRender = true;
          if (gpu) gpu.shadowMap.needsUpdate = true;
        }
        if (p.selected !== lastPart) {
          crane.select(p.selected);
          lastPart = p.selected;
          needsRender = true;
          if (closeup && p.selected) cameraTo("joint");
        }
        flight?.(time);
        controls.autoRotate = p.autoRotate && !flight;
        const cameraMoved = controls.update(software ? 0.065 : Math.max(dt, 0.001));
        if (autoFit && controls.autoRotate && cameraMoved) fit();
        if (needsRender || cameraMoved || p.labels !== lastLabels) {
          lastLabels = p.labels;
          camera.updateMatrixWorld();
          orient(camera);
          layoutCallouts(
            crane.markers,
            buttons.current,
            camera,
            width,
            height,
            fullWidth,
            p.labels,
            p.selected,
          );
          renderer!.render(scene, camera);
          needsRender = false;
        }
      }
      frame();
      setReady(true);
      current.current.onReady();
      cleanup = () => {
        observer.disconnect();
        visibility.disconnect();
        canvas.removeEventListener("pointerdown", pointerDown);
        canvas.removeEventListener("pointermove", pointerMove);
        canvas.removeEventListener("wheel", releaseFrame);
        canvas.removeEventListener("pointerup", pointerUp);
        canvas.removeEventListener("webglcontextlost", contextLost);
        controls.dispose();
        crane.dispose();
        trailGeometry.dispose();
        (trail.material as THREE.Material).dispose();
        markings.geometry.dispose();
        markings.material.dispose();
        floor.geometry.dispose();
        (floor.material as THREE.Material).dispose();
        grid.geometry.dispose();
        (grid.material as THREE.Material).dispose();
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
        const contactMesh = contacts.children[0] as THREE.Mesh;
        contactMesh.geometry.dispose();
        (contactMesh.material as THREE.Material).dispose();
        contactTexture?.dispose();
        key.shadow.dispose();
        environment?.dispose();
        gpu?.dispose();
        canvas.remove();
      };
    } catch (error) {
      console.error("Unable to initialize 3D viewer", error);
      setFailure(true);
      if (renderer instanceof THREE.WebGLRenderer) renderer.dispose();
      renderer?.domElement.remove();
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [retry]);

  return (
    <div ref={container} className="canvas-host">
      <div className="compass" aria-hidden="true" ref={compass} />
      {compatible && ready && !failure && <span className="compatibility-label">Mode compatible</span>}
      {!ready && !failure && (
        <div className="viewer-loading">
          <LoaderCircle className="spin" size={24} />
          <span>Assemblage de la grue…</span>
        </div>
      )}
      {failure && (
        <div className="viewer-fallback">
          <img src="./reference/pk-53002-sh.jpg" alt="Rendu officiel de la PK 53002 SH repliée" />
          <div>
            <strong>La 3D n’est pas disponible ici.</strong>
            <p>
              Les caractéristiques restent consultables. Essaie de relancer la vue ou d’ouvrir le site dans
              Safari ou Chrome.
            </p>
            <button onClick={() => setRetry((v) => v + 1)}>
              <RotateCcw size={16} />
              Relancer la 3D
            </button>
          </div>
        </div>
      )}
      {PARTS.map((part) => (
        <button
          key={part.id}
          ref={(el) => {
            buttons.current[part.id] = el;
          }}
          className={`hotspot ${props.selected === part.id ? "is-selected" : ""}`}
          style={{ visibility: "hidden" }}
          aria-label={`Explorer ${part.title}`}
          aria-pressed={props.selected === part.id}
          title={part.title}
          tabIndex={props.labels && ready && !failure ? 0 : -1}
          onClick={() => props.onSelect(part.id)}
        >
          <i aria-hidden="true" />
          <b>{part.number}</b>
        </button>
      ))}
    </div>
  );
});
export default Viewer;
