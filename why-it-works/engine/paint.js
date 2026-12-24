// Painted textures for the drawn style: flat colour with hand-made detail (grass blades, plank seams, dirt specks,
// fabric weave, brushed metal). Each returns a material map; pass it to a material: new T.MeshLambertMaterial({map}).
//
//   import {grass, planks, dirt, paving, fabric, plastic, metal} from './paint.js'
//   box(world, [20, .1, 20], new T.MeshLambertMaterial({map: grass([8, 8])}), [0, -.05, 0], false)
//
// repeat [x, y] says how many times the picture repeats across the surface. Every texture is the same on every run.
import * as T from 'three'

function make(w, h, draw, repeat = [1, 1], seed = 3) {
  const cn = document.createElement('canvas')
  cn.width = w
  cn.height = h
  const c = cn.getContext('2d')
  let s = seed
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  draw(c, w, h, r)
  const t = new T.CanvasTexture(cn)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(...repeat)
  return t
}
const shade = (hex, k) => {
  const c = new T.Color(hex)
  const hsl = {}
  c.getHSL(hsl)
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + k)))
  return '#' + c.getHexString()
}
function speckle(c, w, h, r, n, colors, size = [1, 3]) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[i % colors.length]
    const z = size[0] + r() * (size[1] - size[0])
    c.fillRect(r() * w, r() * h, z, z * (0.6 + r()))
  }
}

export const grass = (repeat = [4, 4], base = '#7dc15a') =>
  make(512, 512, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) {
      c.fillStyle = r() < 0.5 ? shade(base, -0.05) + '88' : shade(base, 0.04) + '88'
      c.beginPath()
      c.ellipse(r() * w, r() * h, 30 + r() * 60, 18 + r() * 40, r() * 3, 0, Math.PI * 2)
      c.fill()
    }
    c.lineCap = 'round'
    for (let i = 0; i < 1400; i++) {
      const x = r() * w, y = r() * h, l = 5 + r() * 9
      c.strokeStyle = r() < 0.6 ? shade(base, -0.12) : shade(base, 0.1)
      c.lineWidth = 1.4
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + (r() - 0.5) * 4, y - l)
      c.stroke()
    }
  }, repeat, 11)

export const planks = (repeat = [1, 1], base = '#c1844f', boards = 6, seams = '#5a3a26') =>
  make(512, 512, (c, w, h, r) => {
    const bh = h / boards
    for (let b = 0; b < boards; b++) {
      c.fillStyle = shade(base, (r() - 0.5) * 0.06)
      c.fillRect(0, b * bh, w, bh)
      c.strokeStyle = shade(base, -0.07) + 'aa'
      c.lineWidth = 1.5
      for (let g = 0; g < 4; g++) {
        const y = b * bh + bh * (0.2 + r() * 0.6)
        c.beginPath()
        c.moveTo(0, y)
        c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 8, w * 0.6, y + (r() - 0.5) * 8, w, y)
        c.stroke()
      }
      c.fillStyle = seams
      c.fillRect(0, b * bh, w, 3.5)
      const cut = r() * w
      c.fillRect(cut, b * bh, 3.5, bh)
    }
  }, repeat, 5)

export const dirt = (repeat = [2, 2], base = '#8e5b3c') =>
  make(512, 512, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    speckle(c, w, h, r, 700, [shade(base, -0.12), shade(base, -0.2), shade(base, 0.07)], [2, 6])
  }, repeat, 17)

export const paving = (repeat = [2, 2], base = '#cdb79a', lines = '#8b7660') =>
  make(512, 512, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    speckle(c, w, h, r, 500, [shade(base, -0.05), shade(base, 0.04)], [2, 4])
    c.fillStyle = lines
    for (let y = 0; y < h; y += 128) {
      c.fillRect(0, y, w, 4)
      for (let x = (y / 128) % 2 ? 64 : 0; x < w; x += 128) c.fillRect(x, y, 4, 128)
    }
  }, repeat, 23)

export const fabric = (repeat = [2, 2], base = '#2f4f9c') =>
  make(256, 256, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 3) {
      c.fillStyle = y % 6 ? shade(base, 0.025) : shade(base, -0.03)
      c.fillRect(0, y, w, 1)
    }
    speckle(c, w, h, r, 300, [shade(base, -0.06), shade(base, 0.05)], [1, 3])
  }, repeat, 29)

export const plastic = (repeat = [1, 1], base = '#4b5262') =>
  make(256, 256, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    speckle(c, w, h, r, 420, [shade(base, -0.04), shade(base, 0.04)], [1, 2])
  }, repeat, 31)

export const metal = (repeat = [1, 1], base = '#a7b0bb') =>
  make(256, 256, (c, w, h, r) => {
    c.fillStyle = base
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      c.strokeStyle = r() < 0.5 ? shade(base, 0.06) + '99' : shade(base, -0.06) + '99'
      c.lineWidth = 1
      const y = r() * h
      c.beginPath()
      c.moveTo(r() * w * 0.3, y)
      c.lineTo(w * (0.6 + r() * 0.4), y + (r() - 0.5) * 3)
      c.stroke()
    }
  }, repeat, 37)
