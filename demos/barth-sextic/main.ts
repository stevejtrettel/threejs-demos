import { surfacePage } from '../_shared/implicit/page.ts'

surfacePage({
  title: 'Barth sextic',
  text: `<p>Degree six, with 65 double points: the most a sextic can have. Fifty are finite.
    Thirty lie on the unit sphere and twenty on the sphere of radius √3.</p>
    <p>The surface is pinched to a point at each one, so growth stops there from both sides. The beads
    are where the report found a singular point inside a hole of the mesh.</p>`,
  eye: [5.6, -6.6, 3.4],
  colors: ['#c4473a', '#f3dfb4'],
  spacings: [0.15, 0.25],
  worker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  facts({ faces, beads, report, missed }) {
    return {
      Triangles: faces.length / 3,
      Pieces: report.components,
      'Double points found': beads.length,
      'Holes around them': report.holes.length,
      Rims: report.rims.length,
      'Pinched vertices': report.pinched.length,
      'Scanned points not covered': missed,
    }
  },
})
