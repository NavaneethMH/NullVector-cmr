import * as THREE from 'three'

// A made-up landscape with the three kinds of site TerraSentinel looks at:
// an aquifer area (water), a landfill mound (methane) and a terraced open pit (mine).
// It is an illustration, not real terrain data.

export type SiteKey = 'aquatrace' | 'methanemap' | 'mineregen'

export const SITE_POS: Record<SiteKey, [number, number]> = {
  aquatrace: [-42, -8],
  methanemap: [8, 28],
  mineregen: [46, -30],
}

const SITE_COLOR: Record<SiteKey, number> = {
  aquatrace: 0x3a8fd6,
  methanemap: 0xe0892e,
  mineregen: 0x7cbf4a,
}

// ---- tiny value-noise, so the terrain needs no extra library ----
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function noise(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, y: number): number {
  let total = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < 5; i++) {
    total += amp * noise(x * freq, y * freq)
    amp *= 0.5
    freq *= 2
  }
  return total
}

function dist(x: number, z: number, key: SiteKey) {
  const [sx, sz] = SITE_POS[key]
  return Math.hypot(x - sx, z - sz)
}

export function heightAt(x: number, z: number): number {
  let h = fbm(x * 0.018 + 3, z * 0.018 + 7) * 22 - 7

  // Mine: stepped benches, like a real open pit
  const dm = dist(x, z, 'mineregen')
  if (dm < 20) {
    const depth = (1 - dm / 20) * 16
    h = Math.min(h, 4) - Math.floor(depth / 2.6) * 2.6
  }
  // Landfill: a smooth raised mound
  const dl = dist(x, z, 'methanemap')
  if (dl < 13) h += (1 - (dl / 13) ** 2) * 7
  // Aquifer: a low, wet basin
  const da = dist(x, z, 'aquatrace')
  if (da < 26) h -= (1 - da / 26) * 9
  return h
}

const C = {
  sand: new THREE.Color('#c9b98f'),
  grassLow: new THREE.Color('#5e8a3a'),
  grassHigh: new THREE.Color('#3f6a2c'),
  rock: new THREE.Color('#8a7f6b'),
  pit: new THREE.Color('#a0583a'),
  waste: new THREE.Color('#7b7262'),
}

function colourAt(x: number, z: number, h: number): THREE.Color {
  if (dist(x, z, 'mineregen') < 21) return C.pit.clone().lerp(C.rock, (Math.floor(h) % 2 === 0 ? 0.15 : 0))
  if (dist(x, z, 'methanemap') < 12) return C.waste.clone().lerp(C.grassLow, 0.2)
  if (h < -0.6) return C.sand
  if (h > 9) return C.rock.clone().lerp(C.grassHigh, 0.3)
  const t = Math.min(1, Math.max(0, (h + 1) / 10)) * 0.7 + fbm(x * 0.2, z * 0.2) * 0.3
  return C.grassLow.clone().lerp(C.grassHigh, t)
}

export interface DescentScene {
  setProgress(p: number): void
  setPointer(x: number, y: number): void
  resize(w: number, h: number): void
  setRunning(on: boolean): void
  dispose(): void
}

export interface SceneOptions {
  animate: boolean
  // Called every frame with the screen position of each site, for the HTML labels
  onLabels?: (pos: Record<SiteKey, { x: number; y: number; visible: boolean }>) => void
}

export function createDescentScene(canvas: HTMLCanvasElement, opts: SceneOptions): DescentScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  const space = new THREE.Color('#1B1916')
  const haze = new THREE.Color('#b9cdd0')
  scene.background = space.clone()
  scene.fog = new THREE.Fog(space.clone(), 140, 330)

  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2000)

  scene.add(new THREE.HemisphereLight(0xdfeee5, 0x2a2a20, 1.1))
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6)
  sun.position.set(-80, 120, 60)
  scene.add(sun)

  // ---- terrain ----
  // Large enough that the edges are lost in the fog, so it never looks like a board
  const SIZE = 520
  const SEG = 300
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colours = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = heightAt(x, z)
    pos.setY(i, h)
    const c = colourAt(x, z, h)
    colours.set([c.r, c.g, c.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  geo.computeVertexNormals()
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }))
  scene.add(terrain)

  // Contour lines laid over the terrain, like a survey sheet seen from above
  const grid = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.05 }),
  )
  scene.add(grid)

  // ---- water table in the basin ----
  // One flat water surface with a hole cut out over the mine, so the pit stays dry
  const waterShape = new THREE.Shape()
  waterShape.moveTo(-SIZE / 2, -SIZE / 2)
  waterShape.lineTo(SIZE / 2, -SIZE / 2)
  waterShape.lineTo(SIZE / 2, SIZE / 2)
  waterShape.lineTo(-SIZE / 2, SIZE / 2)
  const [mx, mz] = SITE_POS.mineregen
  const hole = new THREE.Path()
  // Shape space is x/y; after rotating flat, shape y becomes -z
  hole.absarc(mx, -mz, 21, 0, Math.PI * 2, true)
  waterShape.holes.push(hole)
  const water = new THREE.Mesh(
    new THREE.ShapeGeometry(waterShape, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1d6aa8, transparent: true, opacity: 0.82, roughness: 0.25, metalness: 0.1 }),
  )
  water.position.y = -1.1
  scene.add(water)

  // ---- site beacons: a light column and a pulsing ring at each site ----
  const beacons: { key: SiteKey; ring: THREE.Mesh; beam: THREE.Mesh; anchor: THREE.Vector3 }[] = []
  ;(Object.keys(SITE_POS) as SiteKey[]).forEach((key, idx) => {
    const [x, z] = SITE_POS[key]
    const y = Math.max(heightAt(x, z), -1.1)
    const colour = SITE_COLOR[key]
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 70, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    beam.position.set(x, y + 35, z)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.8, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    )
    ring.position.set(x, y + 0.3, z)
    ring.userData.phase = idx * 0.9
    scene.add(beam, ring)
    beacons.push({ key, ring, beam, anchor: new THREE.Vector3(x, y + 6, z) })
  })

  // ---- star field, seen only from orbit ----
  const STAR_COUNT = 1400
  const starPos = new Float32Array(STAR_COUNT * 3)
  for (let i = 0; i < STAR_COUNT; i++) {
    const r = 500 + hash(i, 1) * 500
    const th = hash(i, 2) * Math.PI * 2
    const ph = hash(i, 3) * Math.PI * 0.45
    starPos.set([r * Math.sin(ph) * Math.cos(th), 120 + r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false })
  scene.add(new THREE.Points(starGeo, starMat))

  // ---- camera path: orbit -> region -> each site in turn ----
  const camPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 300, 40),
    new THREE.Vector3(-30, 150, 110),
    new THREE.Vector3(-70, 42, 30),
    new THREE.Vector3(-10, 34, 70),
    new THREE.Vector3(70, 30, 5),
    new THREE.Vector3(85, 60, 70),
  ])
  const lookPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-15, 0, 0),
    new THREE.Vector3(-42, -2, -8),
    new THREE.Vector3(8, 2, 28),
    new THREE.Vector3(46, -4, -30),
    new THREE.Vector3(10, 0, -5),
  ])

  let target = 0
  let current = 0
  const pointer = new THREE.Vector2()
  const pointerSmooth = new THREE.Vector2()
  let width = 1
  let height = 1
  let running = false
  let raf = 0
  const clock = new THREE.Clock()
  const tmp = new THREE.Vector3()
  const look = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)

  function frame() {
    const t = clock.getElapsedTime()
    // Ease toward the scroll position, so fast scrolling still looks smooth
    current += (target - current) * (opts.animate ? 0.08 : 1)
    pointerSmooth.lerp(pointer, opts.animate ? 0.06 : 1)

    const p = Math.min(0.9999, Math.max(0, current))
    camPath.getPointAt(p, camera.position)
    lookPath.getPointAt(p, look)

    // Mouse parallax: nudge the camera sideways and up a little
    right.subVectors(look, camera.position).cross(up).normalize()
    camera.position.addScaledVector(right, pointerSmooth.x * 6)
    camera.position.y += pointerSmooth.y * 3
    camera.lookAt(look)

    // Sky goes from space-dark to daylight haze as we come down
    const sky = Math.min(1, Math.max(0, (p - 0.12) / 0.3))
    ;(scene.background as THREE.Color).copy(space).lerp(haze, sky)
    ;(scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color)
    // Fog distance follows altitude: from orbit the centre stays clear and the edges dissolve
    const fog = scene.fog as THREE.Fog
    fog.far = Math.max(300, camera.position.y * 1.55)
    fog.near = fog.far * 0.42
    starMat.opacity = 0.8 * (1 - Math.min(1, p / 0.2))
    // Light columns only appear once we are low enough for them to read as columns
    const beamFade = Math.min(1, Math.max(0, (p - 0.12) / 0.1))
    if (!opts.animate) beacons.forEach(({ beam }) => ((beam.material as THREE.MeshBasicMaterial).opacity = beamFade * 0.3))

    if (opts.animate) {
      beacons.forEach(({ ring, beam }) => {
        const k = (t * 0.6 + ring.userData.phase) % 1
        ring.scale.setScalar(1 + k * 2.2)
        ;(ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)
        ;(beam.material as THREE.MeshBasicMaterial).opacity = beamFade * (0.25 + 0.12 * Math.sin(t * 2 + ring.userData.phase))
      })
      water.position.y = -1.1 + Math.sin(t * 0.8) * 0.08
    }

    renderer.render(scene, camera)

    if (opts.onLabels) {
      const out = {} as Record<SiteKey, { x: number; y: number; visible: boolean }>
      beacons.forEach(({ key, anchor }) => {
        tmp.copy(anchor).project(camera)
        out[key] = {
          x: (tmp.x * 0.5 + 0.5) * width,
          y: (-tmp.y * 0.5 + 0.5) * height,
          visible: tmp.z < 1 && p > 0.18 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1,
        }
      })
      opts.onLabels(out)
    }

    const settling = Math.abs(target - current) > 0.0005 || pointerSmooth.distanceTo(pointer) > 0.001
    if (running && (opts.animate || settling)) raf = requestAnimationFrame(frame)
    else raf = 0
  }

  function kick() {
    if (running && !raf) raf = requestAnimationFrame(frame)
  }

  return {
    setProgress(p) {
      target = p
      kick()
    },
    setPointer(x, y) {
      pointer.set(x, y)
      kick()
    },
    resize(w, h) {
      width = w
      height = h
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      if (!raf) frame()
    },
    setRunning(on) {
      running = on
      if (on) kick()
      else {
        cancelAnimationFrame(raf)
        raf = 0
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      running = false
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose()
      })
      renderer.dispose()
    },
  }
}
