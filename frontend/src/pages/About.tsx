export function About() {
  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Data Sources, Methods & Limitations</h1>
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700">
        <section>
          <h2 className="font-bold text-slate-900">Evidence Classification</h2>
          <p className="mt-1">Every analytical output carries one of four labels: <strong>OBSERVED</strong>, <strong>DERIVED</strong>, <strong>MODELLED</strong>, or <strong>SYNTHETIC</strong>. Current MVP demonstration datasets are clearly labelled <strong>SYNTHETIC</strong>.</p>
        </section>
        <section>
          <h2 className="font-bold text-slate-900">Modules & Methods</h2>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li><strong>AquaTrace:</strong> Rule-based BIS IS 10500:2012 drinking-water limit checks and Inverse Distance Weighting (IDW) spatial interpolation. Nearby well measurements do not certify household water safety.</li>
            <li><strong>MethaneMap:</strong> Rolling 60-day z-score anomaly detection on XCH4 time series. Satellite pixels (~5.5 × 7 km) are larger than individual landfills; flagged days are area-level signals, not confirmed leaks.</li>
            <li><strong>MineRegen:</strong> Sentinel-2 NDVI change detection (ΔNDVI ±0.2 thresholds) with area statistics in hectares. Vegetation recovery does not prove soil or water safety.</li>
            <li><strong>Optimisation Engine:</strong> Weighted-sum MCDA + 0/1 knapsack over candidate interventions.</li>
          </ul>
        </section>
        <section>
          <h2 className="font-bold text-slate-900">Team</h2>
          <p className="mt-1">Built by Team NullVector (4 members).</p>
        </section>
      </div>
    </div>
  )
}
