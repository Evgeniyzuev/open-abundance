/** The sky shown before anything is known, also while the Path code itself is loading (docs/PATH_EXPERIENCE.md). */
export default function PathHomeSky() {
  return (
    <section className="path-home" aria-busy="true">
      <div className="path-destination" />
      <div className="path-map-wrap"><div className="star-map star-map-sky" /></div>
    </section>
  );
}
