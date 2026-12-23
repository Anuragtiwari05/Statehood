// Seats and stands people from "All Characters" by RachelC04, dressed for parliament. Colours are kept in the points.
//   node tools/build-members.mjs <folder with folk.glb>
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, simplify, weld } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const source = await io.read(`${process.argv[2]}/folk.glb`)
const root = source.getRoot()
const parents = new Map()
for (const n of root.listNodes()) for (const c of n.listChildren()) parents.set(c, n)
// Skeleton number, then the colour of each piece of clothing by a part of its name.
const PEOPLE = {
  member1: [0, { base: '#a9764f', Shirt: '#232c3d', Black: '#191c22' }],
  member2: [5, { Skin: '#8a5a3a', shirt: '#e6e1d3', black: '#dcd6c6', hair: '#14100e' }],
  member3: [7, { Skin: '#9c6a45', shirt: '#3a3f46', black: '#26282c', hair: '#8d8983' }],
  member4: [11, { skin: '#c08a63', hair: '#1c120e', Hair_pin: '#111111', Blazer: '#7a1f33', shirt: '#e8e2d6', jeans: '#2a2a30' }],
  member5: [10, { skin: '#a87550', hair: '#120d0b', black: '#111111', jumper: '#1f5d57', jeans: '#1d4d49', shoes: '#241a16' }],
}
// Travellers and the people who work in a station: they stand, and some of them also sit.
const OTHERS = {
  traveller1: [1, { base: '#8f5f3e', Shirt: '#3f6f9a', Black: '#23262d' }],
  traveller2: [2, { base: '#a9764f', shirt: '#b5402f', other: '#26221f' }],
  traveller3: [6, { Skin: '#7d5234', shirt: '#e3a63a', black: '#3a4258', hair: '#14100e' }],
  traveller4: [8, { skin: '#b98660', shirt: '#e9e2cf', overalls: '#35557c', shoe_white: '#e8e6e0', shoe_black: '#1a1a1a', hair: '#1c120e' }],
  traveller5: [10, { skin: '#9c6a45', hair: '#120d0b', black: '#111111', jumper: '#8a3b63', jeans: '#2f3d57', shoes: '#241a16' }],
  traveller6: [7, { Skin: '#a87550', shirt: '#5f7f5a', black: '#4a3f33', hair: '#a6a19a' }],
  traveller7: [3, { skin: '#a9764f', hair: '#1c120e', Skirt: '#d8743c', White: '#f0ead8' }],
  clerk1: [9, { skin: '#a87550', hair: '#14100e', apron: '#1f5d57', shirt: '#ece6d6', jeans: '#23262d', shoe_black: '#111111' }],
  clerk2: [4, { skin: '#8f5f3e', hair: '#120d0b', shirt: '#ece6d6', jeans: '#23262d', apron: '#7a2f24' }],
}
const SEATED = ['traveller1', 'traveller2', 'traveller5']
const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)

function person(number, colors, sits) {
  const skin = root.listSkins()[number]
  const nodes = root.listNodes().filter((n) => n.getSkin() === skin && n.getMesh())
  const joints = skin.listJoints()
  const local = new Map()
  const world = (n) => {
    const own = local.get(n) ?? new THREE.Matrix4().fromArray(n.getMatrix())
    const p = parents.get(n)
    return p ? world(p).clone().multiply(own) : own.clone()
  }
  const turn = (name, axis, degrees) => {
    const n = joints.find((j) => j.getName().replace(/_\d+$/, '') === name)
    if (!n) return
    const w = world(n)
    const at = new THREE.Vector3().setFromMatrixPosition(w)
    const spin = new THREE.Matrix4().makeRotationAxis(axis, (degrees * Math.PI) / 180)
    const moved = new THREE.Matrix4().makeTranslation(at).multiply(spin).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())).multiply(w)
    local.set(n, world(parents.get(n)).invert().multiply(moved))
  }
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    turn(`upper_arm.${s}`, Z, -k * (sits ? 20 : 24))
    if (!sits) continue
    turn(`thigh.${s}`, Z, -k * 4)
    turn(`thigh.${s}`, X, -86)
    turn(`shin.${s}`, X, 84)
    turn(`upper_arm.${s}`, X, -24)
    turn(`forearm.${s}`, X, -58)
  }
  const back = skin.getInverseBindMatrices()
  const bones = joints.map((j, i) => world(j).multiply(new THREE.Matrix4().fromArray(back.getElement(i, []))))
  const [pos, col, index] = [[], [], []]
  const v = new THREE.Vector3()
  for (const n of nodes) {
    for (const p of n.getMesh().listPrimitives()) {
      const name = p.getMaterial().getName()
      const key = Object.keys(colors).sort((a, b) => b.length - a.length).find((k) => name.includes(k))
      const c = new THREE.Color(colors[key] ?? '#777777')
      const [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((s) => p.getAttribute(s))
      const from = pos.length / 3
      for (let i = 0; i < P.getCount(); i++) {
        const [e, j, w] = [P.getElement(i, []), J.getElement(i, []), W.getElement(i, [])]
        const out = new THREE.Vector3()
        const all = w[0] + w[1] + w[2] + w[3] || 1
        for (let k = 0; k < 4; k++) if (w[k]) out.addScaledVector(v.set(...e).applyMatrix4(bones[j[k]]), w[k] / all)
        pos.push(out.x, out.y, out.z)
        col.push(c.r, c.g, c.b)
      }
      for (const i of p.getIndices().getArray()) index.push(from + i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  // Points on the same spot share their light, so that the clothes look soft.
  const same = new Map()
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) {
    const key = [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] * 500)).join()
    if (!same.has(key)) same.set(key, [new THREE.Vector3(), []])
    same.get(key)[0].add(v.fromBufferAttribute(n, i))
    same.get(key)[1].push(i)
  }
  for (const [sum, list] of same.values()) for (const i of list) n.setXYZ(i, ...sum.clone().normalize().toArray())
  g.computeBoundingBox()
  const b = g.boundingBox
  // The hip is the middle of a sitting person.
  const hip = new THREE.Vector3().setFromMatrixPosition(world(joints.find((j) => j.getName().startsWith('spine_'))))
  g.translate(-hip.x, -b.min.y, -hip.z)
  return { pos: g.attributes.position.array, nor: g.attributes.normal.array, col: new Float32Array(col), index: new Uint16Array(index), high: b.max.y - b.min.y }
}

for (const [name, [number, colors]] of Object.entries({ ...PEOPLE, ...OTHERS })) {
  for (const sits of name === 'member1' || SEATED.includes(name) ? [true, false] : [name in PEOPLE]) {
    const m = person(number, colors, sits)
    const doc = new Document()
    const buffer = doc.createBuffer()
    const list = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
    const part = doc.createPrimitive().setIndices(list('SCALAR', m.index)).setAttribute('POSITION', list('VEC3', m.pos)).setAttribute('NORMAL', list('VEC3', m.nor)).setAttribute('COLOR_0', list('VEC3', m.col)).setMaterial(doc.createMaterial('people').setRoughnessFactor(0.85).setMetallicFactor(0))
    doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh().addPrimitive(part)))
    // Many travellers are in the picture at once.
    if (name in OTHERS) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 900 / (m.index.length / 3), error: 0.008 }))
    const left = part.getIndices().getCount() / 3
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }))
    const file = name in OTHERS ? name + (sits ? '_sits' : '') : sits ? name : 'speaker'
    await io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(`public/rooms/${file}.glb`, doc)
    console.log(file, m.index.length / 3, '->', left, 'triangles', m.high.toFixed(2), 'm')
  }
}
