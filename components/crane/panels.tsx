import { useEffect, useRef } from "react";
import {
  ArrowUpRight,
  ArrowDownToLine,
  ScanSearch,
  CircleHelp,
  X,
  Mouse,
  Hand,
  ChevronDown,
  Focus,
  Layers,
  RotateCcw,
  MousePointerClick,
  BookOpen,
  Activity,
} from "lucide-react";
import { BROCHURE_URL, PARTS, PRODUCT_URL, SPECS, VARIANTS, type PartId } from "@/lib/crane-data";
import type { Telemetry, ViewName } from "./viewer";

export const number = (v: number, digits = 0) =>
  v.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function Guide({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="help-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <article className="guide">
        <div className="section-title">
          <h2 id="help-title">Explorer la grue</h2>
          <button className="square" onClick={close} aria-label="Fermer l’aide">
            <X size={20} />
          </button>
        </div>
        <div className="tips">
          <p>
            <Hand />
            <span>
              <b>Tourner autour de la grue</b>Fais glisser la vue avec un doigt ou le bouton gauche de la
              souris.
            </span>
          </p>
          <p>
            <Mouse />
            <span>
              <b>Zoomer et déplacer</b>Pince avec deux doigts ou utilise la molette. Pour décaler la vue, fais
              glisser deux doigts ou maintiens le clic droit.
            </span>
          </p>
          <p>
            <MousePointerClick />
            <span>
              <b>Identifier une pièce</b>Touche la grue ou un repère numéroté pour découvrir le rôle de la
              pièce dans l’onglet Inspection.
            </span>
          </p>
          <p>
            <Focus />
            <span>
              <b>Retrouver la vue d’ensemble</b>Le bouton de cadrage réaffiche la grue entière. La rotation de
              la caméra est indépendante de celle de la colonne.
            </span>
          </p>
          <p>
            <RotateCcw />
            <span>
              <b>Revenir à la séquence</b>Après un mouvement manuel, la grue rentre ses extensions et se
              replie avant de rejoindre la position demandée.
            </span>
          </p>
        </div>
        <p className="note">
          Étude pédagogique indépendante, sans affiliation avec PALFINGER. Les dimensions et les mouvements
          sont reconstitués. La maquette ne calcule aucune charge admissible.
        </p>
      </article>
    </dialog>
  );
}

export function Specs() {
  return (
    <>
      <div className="section-title">
        <h2>Fiche technique</h2>
        <BookOpen size={19} />
      </div>
      <figure className="reference">
        <img src="./reference/pk-53002-sh.jpg" alt="Grue PK 53002 SH repliée, vue du constructeur" />
        <figcaption>PK 53002 SH · Rendu © PALFINGER</figcaption>
      </figure>
      <p className="note">
        <CircleHelp size={17} />
        <span>
          <b>18,2 t et 21 m sont deux maxima distincts.</b> La charge admissible dépend de la portée et de la
          configuration.
        </span>
      </p>
      <dl className="specs">
        {SPECS.map(([label, value, note]) => (
          <div key={label}>
            <dt>
              {label}
              {note && <small>{note}</small>}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Versions hydrauliques</h3>
      <table>
        <thead>
          <tr>
            <th>Version</th>
            <th>Portée publiée</th>
            <th>Masse</th>
          </tr>
        </thead>
        <tbody>
          {VARIANTS.map((v) => (
            <tr key={v.name}>
              <td>
                <b>{v.name}</b>
              </td>
              <td>{v.reach} m</td>
              <td>{v.weight} kg</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">
        Les portées publiées correspondent à un bras principal à 20°. Les proportions de la maquette ne
        permettent pas de les mesurer.
      </p>
      <a className="button primary wide" href={BROCHURE_URL} target="_blank" rel="noreferrer">
        <ArrowDownToLine size={17} />
        Brochure constructeur PDF
      </a>
      <a className="inline-link" href={PRODUCT_URL} target="_blank" rel="noreferrer">
        Fiche et diagrammes PALFINGER <ArrowUpRight size={15} />
      </a>
    </>
  );
}

type DetailProps = {
  live: Telemetry;
  selected: PartId | null;
  showPart: (part: PartId | null) => void;
  view: ViewName;
  focus: () => void;
  ready: boolean;
  mechanism: boolean;
  toggle: () => void;
};
export function Inspection({ live, selected, showPart, view, focus, ready, mechanism, toggle }: DetailProps) {
  const part = PARTS.find((p) => p.id === selected);
  const reading = live.measurements;
  return (
    <>
      <div className="section-title">
        <h2>Composants</h2>
        <span className="fine">5 ensembles</span>
      </div>
      <div className="parts">
        {PARTS.map((p) => (
          <button
            key={p.id}
            aria-pressed={selected === p.id}
            onClick={() => showPart(p.id === selected ? null : p.id)}
          >
            <span>{p.number}</span>
            {p.title}
            <ChevronDown size={16} />
          </button>
        ))}
      </div>
      {part ? (
        <div className="description" aria-live="polite">
          <h3>{part.title}</h3>
          <p>{part.description}</p>
          <strong>{part.detail}</strong>
          <button className="button primary wide" onClick={focus} disabled={!ready}>
            <ScanSearch size={17} />
            {view === "joint" ? "Revenir à la vue d’ensemble" : "Voir en gros plan"}
          </button>
        </div>
      ) : (
        <p className="hint">
          <MousePointerClick size={16} />
          Sélectionne un numéro ou une pièce sur la grue pour l’examiner.
        </p>
      )}
      <button type="button" className="button wide" onClick={toggle} aria-pressed={mechanism}>
        <Layers size={17} />
        {mechanism ? "Masquer les liaisons" : "Afficher les liaisons et les axes"}
      </button>
      <section className="readings">
        <h3>
          <Activity size={17} />
          Mesures de la maquette
        </h3>
        <dl className="angles">
          <div>
            <dt>Bras principal α</dt>
            <dd>{number(live.pose.boom, 1)}°</dd>
          </div>
          <div>
            <dt>Coude β</dt>
            <dd>{number(live.pose.knuckle, 1)}°</dd>
          </div>
          <div>
            <dt>Angle α + β</dt>
            <dd>{number(reading.absoluteAngle, 1)}°</dd>
          </div>
        </dl>
        <h4>Courses des vérins</h4>
        {(
          [
            ["Levage", reading.mainStroke],
            ["Coude", reading.secondStroke],
          ] as const
        ).map(([label, v]) => (
          <div className="stroke" key={label}>
            <span>{label}</span>
            <progress aria-label={label} max={100} value={v} />
            <b>{number(v)} %</b>
          </div>
        ))}
        <h4>Sortie des télescopes</h4>
        <div className="tubes">
          {reading.stages.map((v, i) => (
            <div key={i}>
              <span>T{i + 1}</span>
              <progress max={100} value={v} aria-label={`Télescope ${i + 1}`} />
              <b>{number(v)} %</b>
            </div>
          ))}
        </div>
      </section>
      <details>
        <summary>Fidélité de la cinématique</summary>
        <p>
          Les deux renvois conservent leurs longueurs entre axes. Les tiges et les corps des vérins sont
          rigides. Chaque télescope reste partiellement emboîté.
        </p>
        <p>
          Les cotes des pivots, les courses et l’ordre de sortie sont reconstitués. Seul le dépassement de
          +15° est documenté. Les butées de la maquette ne définissent aucune limite d’utilisation.
        </p>
        <p>
          Cette séquence illustre le mouvement. Elle ne sert ni à manœuvrer une grue ni à calculer une charge.
        </p>
        <a className="inline-link" href={BROCHURE_URL + "#page=6"} target="_blank" rel="noreferrer">
          Power Link Plus · brochure p. 6<ArrowUpRight size={14} />
        </a>
      </details>
    </>
  );
}
