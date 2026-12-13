"use client";
import { useEffect, useRef, useState, useId, type CSSProperties, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  CircleHelp,
  FileText,
  Focus,
  Maximize2,
  Minimize2,
  Minus,
  Mouse,
  Orbit,
  PanelsTopLeft,
  Pause,
  Play,
  Plus,
  Rotate3D,
  RotateCcw,
  RotateCw,
  Route,
  ScanSearch,
  SlidersHorizontal,
  SquareDashed,
  Tags,
  Waypoints,
  X,
  Hand,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import Viewer, { type ViewerHandle, type ViewName, type Telemetry } from "./viewer";
import {
  BROCHURE_URL,
  DEFAULT_POSE,
  PARTS,
  PRESETS,
  PRODUCT_URL,
  SPECS,
  type CranePose,
  type PartId,
} from "@/lib/crane-data";
import {
  INITIAL_JOINTS,
  LIMITS,
  measurements,
  nearestRotation,
  SEQUENCE_PHASES,
  sequencePhase,
  type JointPose,
} from "@/lib/crane-kinematics";
import { PoseSketch } from "./pose-sketch";
import { Guide, Inspection, Specs, number } from "./panels";

function RangeControl({
  label,
  value,
  actual = value,
  min,
  max,
  unit = "°",
  start,
  end,
  onChange,
}: {
  label: string;
  value: number;
  actual?: number;
  min: number;
  max: number;
  unit?: string;
  start?: string;
  end?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="range">
      <div>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>
          {number(actual)}
          {unit === "%" ? " %" : "°"}
        </output>
      </div>
      <input
        type="range"
        id={id}
        min={min}
        max={max}
        step="1"
        value={value}
        aria-valuetext={`${number(value)} ${unit === "°" ? "degrés" : "pour cent"}`}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        style={{ "--amount": (100 * (value - min)) / (max - min) + "%" } as CSSProperties}
      />
      {(start || end) && (
        <div className="ends">
          <span>{start}</span>
          <span>{end}</span>
        </div>
      )}
    </div>
  );
}
function Toggle({
  icon,
  label,
  checked,
  change,
}: {
  icon: ReactNode;
  label: string;
  checked: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="toggle">
      {icon}
      <span>{label}</span>
      <Switch aria-label={label} checked={checked} onCheckedChange={change} />
    </label>
  );
}
const pages = [
  ["explore", "Commandes", SlidersHorizontal],
  ["inspect", "Inspection", ScanSearch],
  ["specs", "Fiche technique", FileText],
] as const;
const views = [
  ["perspective", "3/4", Box],
  ["side", "Profil", PanelsTopLeft],
  ["top", "Dessus", SquareDashed],
] as const;
const stepLabels = ["Dégagement", "Ouverture du coude", "Mise en position", "Télescopage"];
function CameraButton({
  label,
  children,
  click,
  pressed,
  disabled,
}: {
  label: string;
  children: ReactNode;
  click: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      className="square"
      title={label}
      aria-label={label}
      onClick={click}
      aria-pressed={pressed}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export default function CraneStudio() {
  const [pose, setPose] = useState<CranePose>(DEFAULT_POSE);
  const [live, setLive] = useState<Telemetry>({
    pose: INITIAL_JOINTS,
    progress: 58,
    limited: false,
    returning: false,
    measurements: measurements(INITIAL_JOINTS),
  });
  const [selected, setSelected] = useState<PartId | null>(null),
    [labels, setLabels] = useState(true),
    [autoRotate, setAutoRotate] = useState(false);
  const [expanded, setExpanded] = useState(false),
    [tab, setTab] = useState("explore"),
    [ready, setReady] = useState(false),
    [view, setView] = useState<ViewName>("perspective");
  const [mechanism, setMechanism] = useState(false),
    [trace, setTrace] = useState(false),
    [playing, setPlaying] = useState(false),
    [paused, setPaused] = useState(false),
    [direction, setDirection] = useState<1 | -1>(1),
    [speed, setSpeed] = useState(1);
  const [help, setHelp] = useState(false),
    [orbited, setOrbited] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const viewer = useRef<ViewerHandle>(null);
  const snapshot = useRef({ pose, live, selected, labels, view, playing, paused });
  snapshot.current = { pose, live, selected, labels, view, playing, paused };
  const phase = sequencePhase(live.progress);
  const setCamera = (v: ViewName) => {
    setAutoRotate(false);
    setOrbited(false);
    setView(v);
    viewer.current?.view(v);
  };
  const stop = () => {
    setPlaying(false);
    setPaused(false);
  };
  const seek = (deployment: number) => {
    stop();
    setPose((p) => ({ ...p, mode: "sequence", deployment }));
  };
  const setMode = (mode: string) => {
    stop();
    setPose((p) => ({
      ...p,
      ...snapshot.current.live.pose,
      deployment: snapshot.current.live.progress,
      mode: mode as CranePose["mode"],
    }));
  };
  const setJoint = (key: keyof JointPose, value: number) => {
    stop();
    setPose((p) => ({
      ...p,
      deployment: p.mode === "sequence" ? snapshot.current.live.progress : p.deployment,
      [key]: value,
    }));
  };
  const reset = () => {
    stop();
    setSpeed(1);
    setLabels(true);
    setPose({ ...DEFAULT_POSE });
    setSelected(null);
    setAutoRotate(false);
    setMechanism(false);
    setTrace(false);
    viewer.current?.clearTrail();
    setCamera("perspective");
  };
  const navigate = (name: string) => {
    setTab(name);
    panel.current?.scrollTo(0, 0);
  };
  const showPart = (id: PartId | null) => {
    setSelected(id);
    if (!id && snapshot.current.view === "joint") setCamera("perspective");
    if (id) {
      setExpanded(false);
      navigate("inspect");
    }
  };
  const play = (d: 1 | -1) => {
    if (playing && direction === d) {
      setPlaying(false);
      setPaused(true);
      setPose((p) => ({ ...p, deployment: live.progress }));
      return;
    }
    setDirection(d);
    setPaused(false);
    setPose((p) => ({ ...p, mode: "sequence" }));
    setPlaying(true);
  };
  const finishPlayback = (deployment: number) => {
    setPlaying(false);
    setPaused(false);
    setPose((p) => ({ ...p, deployment }));
  };
  const detailView = () => setCamera(view === "joint" ? "perspective" : "joint");
  const phaseIndex = SEQUENCE_PHASES.indexOf(phase);
  const normalized = (n: number) => {
    const a = (((n % 360) + 540) % 360) - 180;
    return a === -180 && n > 0 ? 180 : a;
  };
  const recenter = () => setCamera(view === "joint" ? "perspective" : view);
  const changeTab = (key: string) => {
    if (key !== "inspect") {
      setSelected(null);
      if (view === "joint") setCamera("perspective");
    }
    navigate(key);
  };

  useEffect(() => {
    if (!expanded) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener("keydown", esc);
    };
  }, [expanded]);
  useEffect(() => {
    type MC = {
      registerTool: (
        tool: {
          name: string;
          title: string;
          description: string;
          inputSchema: object;
          annotations: object;
          execute: (input: unknown) => unknown;
        },
        options: { signal: AbortSignal },
      ) => unknown;
    };
    const mc = (document as Document & { modelContext?: MC }).modelContext;
    if (!mc?.registerTool) return;
    const lifecycle = new AbortController();
    const register = (tool: Parameters<MC["registerTool"]>[0]) => {
      try {
        Promise.resolve(mc.registerTool(tool, { signal: lifecycle.signal })).catch(() => {});
      } catch {}
    };
    register({
      name: "get_crane_details",
      title: "Lire la fiche et la cinématique",
      description:
        "Retourne les données constructeur, les commandes et la pose affichée de la reconstruction. Les courses sont relatives au modèle, sans calcul de levage.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, untrustedContentHint: false },
      execute: () => ({
        model: "PK 53002 SH",
        ...snapshot.current,
        specifications: SPECS,
        source: PRODUCT_URL,
        representation: "Reconstruction cinématique, cotes et courses illustratives",
      }),
    });
    register({
      name: "configure_crane_view",
      title: "Commander la grue 3D",
      description:
        "Pilote une séquence illustrative ou les articulations indépendantes. deployment ne se combine pas avec boom, knuckle ou extension. Les commandes évoluent progressivement ; la réponse distingue commande et pose affichée.",
      inputSchema: {
        type: "object",
        properties: {
          deployment: { type: "number", minimum: 0, maximum: 100 },
          boom: { type: "number", minimum: 0, maximum: 82 },
          knuckle: { type: "number", minimum: -155, maximum: 15 },
          extension: { type: "number", minimum: 0, maximum: 100 },
          rotation: { type: "number", minimum: -3600, maximum: 3600 },
          view: { type: "string", enum: ["perspective", "side", "top", "joint"] },
          part: { type: "string", enum: PARTS.map((p) => p.id) },
        },
        minProperties: 1,
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute: async (input: unknown) => {
        if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Objet attendu");
        const o = input as Record<string, unknown>;
        if (
          !Object.keys(o).length ||
          Object.keys(o).some(
            (k) => !["deployment", "boom", "knuckle", "extension", "rotation", "view", "part"].includes(k),
          )
        )
          throw new Error("Paramètre inconnu ou manquant");
        const bounds = {
          deployment: [0, 100],
          boom: [0, 82],
          knuckle: [-155, 15],
          extension: [0, 100],
          rotation: [-3600, 3600],
        };
        for (const [k, [min, max]] of Object.entries(bounds))
          if (
            o[k] !== undefined &&
            (typeof o[k] !== "number" || !Number.isFinite(o[k]) || o[k] < min || o[k] > max)
          )
            throw new Error(`${k} hors limites`);
        if (o.view !== undefined && !["perspective", "side", "top", "joint"].includes(o.view as string))
          throw new Error("Vue inconnue");
        if (o.part !== undefined && !PARTS.some((p) => p.id === o.part)) throw new Error("Composant inconnu");
        const manual = ["boom", "knuckle", "extension"].some((k) => o[k] !== undefined);
        if (manual && o.deployment !== undefined)
          throw new Error("Choisir une séquence ou des articulations indépendantes");
        stop();
        setPose((p) => ({
          ...p,
          ...(manual ? snapshot.current.live.pose : {}),
          ...Object.fromEntries(Object.entries(o).filter(([k]) => k in bounds)),
          mode: manual ? "manual" : o.deployment !== undefined ? "sequence" : p.mode,
        }));
        if (o.part) showPart(o.part as PartId);
        if (o.view) setCamera(o.view as ViewName);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return {
          ...snapshot.current,
          representation: "Pose illustrative ; mouvement progressif vers la commande",
        };
      },
    });
    return () => lifecycle.abort();
  }, []);

  return (
    <main className={"studio" + (expanded ? " full" : "")}>
      <header inert={expanded}>
        <div className="brand">
          <img src="./brand/palfinger-logo.svg" alt="PALFINGER" width="107" height="23" />
          <span>Atelier 3D</span>
        </div>
        <div className="resources">
          <button onClick={() => setHelp(true)} aria-label="Aide" title="Aide">
            <CircleHelp size={18} />
            <span>Aide</span>
          </button>
          <a
            href={BROCHURE_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Brochure constructeur PDF"
            title="Brochure constructeur PDF"
          >
            <BookOpen size={17} />
            <span>Brochure</span>
            <ArrowUpRight size={15} />
          </a>
        </div>
      </header>
      <section className="stage" aria-label="Vue 3D de la grue">
        <Viewer
          ref={viewer}
          pose={pose}
          selected={selected}
          labels={labels}
          autoRotate={autoRotate}
          mechanism={mechanism}
          trace={trace}
          playing={playing}
          paused={paused}
          direction={direction}
          speed={speed}
          onSelect={showPart}
          onOrbit={() => {
            setAutoRotate(false);
            setOrbited(true);
          }}
          onReady={() => setReady(true)}
          onTelemetry={setLive}
          onPlaybackEnd={finishPlayback}
        />
        <div className="model">
          <div className="eyebrow">
            <i />
            Grue de chargement
          </div>
          <h1>PK 53002 SH</h1>
          <div className="telemetry" aria-label="Angles de la maquette">
            <span title="Bras principal">
              α <b>{number(live.pose.boom, 1)}°</b>
            </span>
            <span title="Coude">
              β <b>{number(live.pose.knuckle, 1)}°</b>
            </span>
          </div>
        </div>
        <div className="expand glass">
          <CameraButton
            label={expanded ? "Réduire la vue" : "Agrandir la vue"}
            click={() => setExpanded((v) => !v)}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </CameraButton>
        </div>
        <div className="zoom glass">
          <CameraButton label="Zoomer" click={() => viewer.current?.zoom(1)} disabled={!ready}>
            <Plus />
          </CameraButton>
          <CameraButton label="Dézoomer" click={() => viewer.current?.zoom(-1)} disabled={!ready}>
            <Minus />
          </CameraButton>
          <CameraButton label="Recentrer la grue" click={recenter} disabled={!ready}>
            <Focus />
          </CameraButton>
        </div>
        <div className="cameras glass" role="group" aria-label="Caméras">
          {views.map(([key, label, Icon]) => (
            <button
              key={key}
              aria-pressed={key === view && !autoRotate && !orbited}
              onClick={() => setCamera(key)}
              disabled={!ready}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
          <i />
          <CameraButton
            label="Rotation automatique de la caméra"
            click={() => {
              setAutoRotate((v) => !v);
              setOrbited(true);
            }}
            pressed={autoRotate}
            disabled={!ready}
          >
            <Rotate3D />
          </CameraButton>
        </div>
        <div className="gesture">
          <Mouse size={15} /> Glisser pour tourner <i /> Molette pour zoomer
        </div>
        {view === "joint" && expanded && (
          <button className="back glass" onClick={() => setCamera("perspective")}>
            <X size={15} />
            Quitter le gros plan
          </button>
        )}
      </section>
      <nav aria-label="Atelier" inert={expanded}>
        {pages.map(([key, name, Icon]) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => changeTab(key)}>
            <Icon size={18} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <aside ref={panel} aria-label={pages.find(([key]) => key === tab)?.[1]} inert={expanded}>
        {tab === "specs" ? (
          <Specs />
        ) : tab === "inspect" ? (
          <Inspection
            live={live}
            selected={selected}
            showPart={showPart}
            ready={ready}
            view={view}
            focus={detailView}
            mechanism={mechanism}
            toggle={() => setMechanism((v) => !v)}
          />
        ) : (
          <>
            <div className="section-title">
              <h2>Mouvements</h2>
              <button
                className="reset"
                onClick={reset}
                title="Réinitialiser la grue"
                aria-label="Réinitialiser la grue"
              >
                <RotateCcw size={15} />
                Réinitialiser
              </button>
            </div>
            <div className="modes" role="group" aria-label="Mode de pilotage">
              <button
                aria-pressed={pose.mode === "sequence"}
                onClick={() => pose.mode !== "sequence" && setMode("sequence")}
              >
                <Waypoints size={16} />
                Séquence
              </button>
              <button
                aria-pressed={pose.mode === "manual"}
                onClick={() => pose.mode !== "manual" && setMode("manual")}
              >
                <Hand size={16} />
                Manuel
              </button>
            </div>
            {pose.mode === "sequence" ? (
              <div className="sequence">
                <div className="poses" role="group" aria-label="Positions des bras">
                  {PRESETS.map((p) => {
                    const active =
                      Math.abs((playing ? live.progress : pose.deployment) - p.value) < 0.05 &&
                      !live.returning;
                    return (
                      <button
                        key={p.value}
                        aria-pressed={active}
                        onClick={() => {
                          seek(p.value);
                          recenter();
                        }}
                      >
                        <PoseSketch value={p.value} />
                        {p.name}
                        {active && (
                          <i>
                            <Check size={11} strokeWidth={3} />
                          </i>
                        )}
                      </button>
                    );
                  })}
                </div>
                <RangeControl
                  label="Déploiement"
                  value={playing ? live.progress : pose.deployment}
                  actual={live.progress}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={seek}
                />
                <div className="sequence-step">
                  <span className="tickbar">
                    {SEQUENCE_PHASES.map((s, i) => (
                      <i key={s.from} className={i <= phaseIndex ? "on" : ""} />
                    ))}
                  </span>
                  <span>{live.returning ? "Retour à la séquence" : stepLabels[phaseIndex]}</span>
                  <ChevronDown size={14} />
                  <select
                    aria-label="Étape de déploiement"
                    disabled={live.returning}
                    value={phaseIndex}
                    onChange={(e) => seek(SEQUENCE_PHASES[Number(e.target.value)].from)}
                  >
                    {SEQUENCE_PHASES.map((s, i) => (
                      <option key={s.from} value={i}>
                        {i + 1} · {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="playback">
                  {([-1, 1] as const).map((d) => {
                    const active = playing && direction === d;
                    const label = d === 1 ? "Déplier" : "Replier";
                    return (
                      <button
                        key={d}
                        className={"button" + (d === 1 ? " primary" : "")}
                        onClick={() => play(d)}
                        disabled={
                          !ready ||
                          live.returning ||
                          (!active && (d === 1 ? live.progress > 99.99 : live.progress < 0.01))
                        }
                      >
                        {active ? (
                          <Pause size={15} fill="currentColor" />
                        ) : (
                          <Play
                            size={14}
                            fill="currentColor"
                            style={{ transform: d < 0 ? "rotate(180deg)" : undefined }}
                          />
                        )}
                        {active ? "Pause" : label}
                      </button>
                    );
                  })}
                  <button
                    className="button speed"
                    onClick={() => setSpeed((s) => (s === 1 ? 0.25 : s === 0.25 ? 0.5 : 1))}
                    title="Changer la vitesse"
                    aria-label={`Changer la vitesse, actuellement ×${number(speed, speed === 0.25 ? 2 : speed === 0.5 ? 1 : 0)}`}
                  >
                    ×{number(speed, speed === 0.25 ? 2 : speed === 0.5 ? 1 : 0)}
                  </button>
                </div>
              </div>
            ) : (
              <div className="manual">
                <RangeControl
                  label="Bras principal · α"
                  value={pose.boom}
                  actual={live.pose.boom}
                  min={LIMITS.boom[0]}
                  max={LIMITS.boom[1]}
                  start="0°"
                  end="82°"
                  onChange={(v) => setJoint("boom", v)}
                />
                <RangeControl
                  label="Coude · β"
                  value={pose.knuckle}
                  actual={live.pose.knuckle}
                  min={LIMITS.knuckle[0]}
                  max={LIMITS.knuckle[1]}
                  start="−155°"
                  end="+15°"
                  onChange={(v) => setJoint("knuckle", v)}
                />
                <RangeControl
                  label="Extensions télescopiques"
                  value={pose.extension}
                  actual={live.pose.extension}
                  min={0}
                  max={100}
                  unit="%"
                  start="Rentrées"
                  end="6 éléments sortis"
                  onChange={(v) => setJoint("extension", v)}
                />
                {live.limited && (
                  <p className="note" role="status">
                    Le coude s’ouvre automatiquement pour dégager le sol ou la colonne.
                  </p>
                )}
              </div>
            )}
            <section className="rotation">
              <RangeControl
                label="Rotation de la colonne"
                value={normalized(pose.rotation)}
                actual={normalized(live.pose.rotation)}
                min={-180}
                max={180}
                onChange={(v) => setJoint("rotation", pose.rotation - normalized(pose.rotation) + v)}
              />
              <div className="turns">
                <button className="button" onClick={() => setJoint("rotation", pose.rotation - 90)}>
                  <RotateCcw size={15} />
                  −90°
                </button>
                <button
                  className="button"
                  onClick={() => setJoint("rotation", nearestRotation(pose.rotation, 0))}
                >
                  0°
                </button>
                <button className="button" onClick={() => setJoint("rotation", pose.rotation + 90)}>
                  +90°
                  <RotateCw size={15} />
                </button>
              </div>
            </section>
            <section className="options">
              <h3>Affichage</h3>
              <Toggle label="Repères des pièces" icon={<Tags />} checked={labels} change={setLabels} />
              <Toggle
                label="Liaisons et axes"
                icon={<Waypoints />}
                checked={mechanism}
                change={setMechanism}
              />
              <Toggle label="Trajectoire du crochet" icon={<Route />} checked={trace} change={setTrace} />
              <Toggle
                label="Rotation automatique"
                icon={<Orbit />}
                checked={autoRotate}
                change={(v) => {
                  setAutoRotate(v);
                  setOrbited(true);
                }}
              />
            </section>
          </>
        )}
        <footer>Maquette pédagogique indépendante · Aucune simulation de charge</footer>
      </aside>
      {help && <Guide close={() => setHelp(false)} />}
    </main>
  );
}
