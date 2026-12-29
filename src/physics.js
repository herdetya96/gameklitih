// Oriented boxes on the ground plane, so bikes and cars are solid.
// box: {x, z, yaw, hw, hl}  (half width, half length)
export function overlap(a, b) { // push that frees a from b: {nx, nz, d}, or null
  const dx = a.x - b.x, dz = a.z - b.z, R = Math.hypot(a.hw, a.hl) + Math.hypot(b.hw, b.hl); if (dx * dx + dz * dz > R * R) return null;
  const s1 = Math.sin(a.yaw), c1 = Math.cos(a.yaw), s2 = Math.sin(b.yaw), c2 = Math.cos(b.yaw); let best = null, bd = 1e9;
  for (const [x, z] of [[s1, c1], [c1, -s1], [s2, c2], [c2, -s2]]) {
    const ra = a.hl * Math.abs(s1 * x + c1 * z) + a.hw * Math.abs(c1 * x - s1 * z), rb = b.hl * Math.abs(s2 * x + c2 * z) + b.hw * Math.abs(c2 * x - s2 * z), s = dx * x + dz * z, o = ra + rb - Math.abs(s);
    if (o <= 0) return null; if (o < bd) { bd = o; const k = s < 0 ? -1 : 1; best = {nx: x * k, nz: z * k, d: o}; }
  }
  return best;
}
export const BIKE = {hw: .34, hl: 1.02};
export const carBox = c => ({x: c.f.x + Math.sin(c.f.yaw) * c.cz, z: c.f.z + Math.cos(c.f.yaw) * c.cz, yaw: c.f.yaw, hw: c.hw, hl: c.hl});
// Static scenery for a long, thin body: one circle near each wheel.
export function scenery(col, p, yaw) {
  let x = 0, z = 0, tag, hard = null, d = 0, soft = true, rec = null; const s = Math.sin(yaw), c = Math.cos(yaw);
  for (const o of [.62, -.55]) { const q = {x: p.x + s * o, z: p.z + c * o}, r = col.resolve(q, .40); p.x += r.x; p.z += r.z; x += r.x; z += r.z; tag = r.tag || tag; if (r.tag && !r.soft) soft = false; rec ||= r.rec; const l = Math.hypot(r.x, r.z); if (l > d) { d = l; hard = {x: r.x / l, z: r.z / l}; } }
  return {x, z, tag, hard, soft: soft && !!tag, rec: soft ? rec : null}; // hard: direction of the firmest contact
}
// What tumbling riders and sliding bikes bounce off: scenery and vehicles.
export const solid = (col, cars) => ({resolve(p, r) {
  const q = col.resolve(p, r); for (const c of cars()) if (c.far < 60 && Math.abs(c.f.x - p.x) < 5 && Math.abs(c.f.z - p.z) < 5) { const m = overlap({x: p.x, z: p.z, yaw: c.f.yaw, hw: r, hl: r}, carBox(c)); if (m) { p.x += m.nx * m.d; p.z += m.nz * m.d; q.x += m.nx * m.d; q.z += m.nz * m.d; } } return q;
}});
