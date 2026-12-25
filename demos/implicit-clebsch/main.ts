import { surfacePage } from '../_shared/implicit/page.ts'

surfacePage({
  title: 'Clebsch cubic',
  text: `<p>Grown from one seed at (0, 0, −⅓) with <code>kit/math/implicit</code>. Growth finds where the
    surface meets the ball of radius 1.2, traces that curve, and starts again from it.</p>
    <p>Color shows Gaussian curvature, from strongly negative (blue) towards zero (cream).</p>`,
  eye: [-3.4, 4.2, -1.2],
  colors: ['#1f6f9c', '#fff0cf'],
  spacings: [0.06, 0.12, 0.04],
  worker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  facts({ faces, report }) {
    const { clean, components, euler, rims, error } = report
    return {
      Triangles: faces.length / 3,
      'Euler characteristic': euler,
      Rims: rims.length,
      Genus: components === 1 ? (2 - euler - rims.length) / 2 : '—',
      'Largest error': error.toExponential(1),
      'Report clean': clean ? 'yes' : 'no',
    }
  },
})
