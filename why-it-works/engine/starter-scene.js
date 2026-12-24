import * as T from 'three'
import {group, box, rod, rounded, solid, outline, lights, aim, projected, label, pop, arrow, canvasTex, seeded, contact} from './ink.js'
import {keys, linear, ease, ramp, mix, pulse} from './timing.js'

// STARTER SCENE: it runs with any script so the pipeline can be tested. Replace all of it with the short's own world.
// The rules (see the skill): build in build(), pose from absolute time in pose(), tie every beat to a spoken word
// with story.cue('word'), list the sounds, keep labels and arrows in overlay().
export function build(world, story) {
  const {line} = story
  const n = story.lines.length
  const L = (i) => line(Math.min(i, n - 1)) // a line's {s, e}, safe for short scripts
  const sun = lights(world, 6)
  const rnd = seeded(5)

  // a table in a garden: ground, table top with a drawn wood grain, a ball and a block
  const grass = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#92a65f'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = i % 2 ? '#7f9452' : '#a3b56d'
      c.fillRect(rnd() * w, rnd() * h, 2, 5)
    }
  }, [20, 20])
  box(world, [60, 0.2, 60], new T.MeshLambertMaterial({map: grass}), [0, -1.1, 0], false)
  const wood = canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#bc8a67'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 120; i++) {
      c.strokeStyle = i % 3 ? '#8a5f4322' : '#ffdec330'
      c.beginPath()
      const y = rnd() * h
      c.moveTo(0, y)
      c.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3)
      c.stroke()
    }
  })
  box(world, [6, 0.2, 3], new T.MeshLambertMaterial({map: wood}), [0, 0, 0], 0x5d3e2a)
  for (const x of [-2.7, 2.7]) for (const z of [-1.2, 1.2]) box(world, [0.2, 1, 0.2], 0x876d52, [x, -0.6, z])
  const block = rounded(world, [0.8, 0.8, 0.8], 0.08, 0x374357, [1.6, 0.5, 0])
  const ball = outline(solid(world, new T.SphereGeometry(0.3, 32, 20), 0xde8747, [0, 0, 0], false), 2.4)
  const shadow = contact(world, 0.3, [0, 0.1, 0])

  const tRoll = L(0).s + 0.3, tHit = L(Math.min(1, n - 1)).s + 0.2
  return {
    sounds: [[tHit, 'thud', 0.3], [L(n - 1).e, 'ding', 0.15]],
    music: 'pad',
    pose(t, camera) {
      // the ball rolls from the left edge and stops against the block on the second line
      const x = linear(t, [[0, -2.4], [tRoll, -2.4], [tHit, 1.05]])[0]
      ball.position.set(x, 0.4, 0)
      ball.rotation.z = -(x + 2.4) / 0.3
      shadow.position.x = x
      block.position.x = 1.6 + 0.12 * ease(t, tHit, tHit + 0.15) - 0.12 * ease(t, tHit + 0.15, tHit + 0.5)
      const [px, py, pz, lx, ly, lz] = keys(t, [[0, 2.5, 2.4, 5.5, 0, 0.3, 0], [tHit, 1.8, 1.4, 3.6, 0.8, 0.4, 0], [story.seconds, -1.5, 2.2, 5, 0, 0.3, 0]])
      camera.position.set(px, py, pz)
      camera.lookAt(lx, ly, lz)
      aim(sun, [0, 0, 0], 4)
    },
    overlay(c, t, camera) {
      if (t >= tHit && t < tHit + 1.5) {
        const [x, y] = projected(block, camera, [0, 0.5, 0])
        label(c, 'STOP', x, y - 260, 120, '#ffc335', pop(t, tHit))
      }
    },
  }
}
