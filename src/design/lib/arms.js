/* turn: rotation that brings the model's face to +Z and its long axis to +Y. grow: size relative to the sword. */
export const ARMS = [
  { id: 'sword', name: '검', key: 'stygius', turn: [0, -Math.PI / 2, 0], grow: 1 },
  { id: 'spear', name: '창', key: 'varatha', turn: [0, -Math.PI / 2, 0], grow: 1.16 },
  { id: 'shield', name: '방패', key: 'aegis', turn: [0, 0, 0], grow: 0.72 },
  { id: 'bow', name: '활', key: 'coronacht', turn: [0, Math.PI / 2, 0], grow: 1.05 },
  { id: 'fist', name: '건틀릿', key: 'malphon', turn: [0, 0, 0], grow: 0.74 },
  { id: 'gun', name: '포', key: 'exagryph', turn: [0, Math.PI / 2, 0], grow: 0.8, roll: 2.35 },
];

/** A weapon centred on its bounding box, `height` units tall, ready to spin about Y. */
export async function holdUpright(T, load, id, height) {
  const arm = ARMS.find((a) => a.id === id);
  const src = await load(T, id === 'fist' ? 'fistr' : id);
  const box = src.userData.box, c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
  const hold = new T.Group(), turn = new T.Group(), inner = new T.Group();
  inner.add(src.clone());
  inner.position.copy(c).negate();
  turn.rotation.set(...arm.turn);
  turn.add(inner);
  hold.add(turn);
  hold.rotation.z = arm.roll ?? 0;
  hold.scale.setScalar((height * arm.grow) / size.y);
  const out = new T.Group();
  out.add(hold);
  return out;
}
