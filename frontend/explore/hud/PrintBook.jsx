// What "Project PDF" prints: every chapter card one after another on white (kicker, title, lead, body, rules,
// stats), and the disclaimer at the end. Hidden on screen; the @media print rules in explore.css show it and hide
// the 3D canvas, the top bar and the live card.
import data from "../data.json";
import { periodText, statText } from "../chapters/cardText";
import { brand, chapters, disclaimer, historicalNote } from "../content";

export default function PrintBook() {
  return (
    <section className="explore-print" aria-hidden="true">
      <p className="explore-print-brand">{brand.name} · {brand.sub}</p>
      {chapters.map((chapter) => {
        const period = periodText(chapter.period, data);
        return (
          <article key={chapter.id} className="explore-print-card">
            <p className="explore-print-kicker">{chapter.kicker}</p>
            <h2>{chapter.title}</h2>
            <p className="explore-print-lead">{chapter.lead}</p>
            <p>{chapter.body}</p>
            {chapter.rules && <ol>{chapter.rules.map((rule) => <li key={rule}>{rule}</li>)}</ol>}
            {chapter.stats.length > 0 && (
              <p className="explore-print-stats">
                {chapter.stats.map((stat) => `${statText(stat, data)} ${stat.label}`).join("   ·   ")}
              </p>
            )}
            {period && <p className="explore-print-small">Period: {period}</p>}
          </article>
        );
      })}
      <p className="explore-print-small">{historicalNote}</p>
      <p className="explore-print-small">{disclaimer}</p>
    </section>
  );
}
