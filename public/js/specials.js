// Special flights: things you do together with somebody else. Lead a lost plane home, fill up behind a
// tanker, take pictures of a giant from close by, find a life raft on the open sea, or stay right behind
// somebody who doesn't want you to.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { byId, paintsFor } from './fleet.js';
import { loadPlane, PlaneModel } from './planes.js';
import { surfaceAt, heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { light } from './atmosphere.js';
import { part, box, pipe } from './weapons.js';
import { save } from './save.js';
import { PADS, DOCKS, dockAt, CARRIER, onShip, padAt, LAUNCH } from './worlddata.js';
import { KTS } from './flight.js';
import { airport, fmtTime, RACES, buildRace } from './missions.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
const metres = (d) => (d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);

export const SPECIAL_KINDS = { lead: 'Lost plane', tank: 'Air refuelling', photo: 'Photo flight', search: 'Sea rescue', winch: 'Helicopter rescue', pads: 'Pinpoint landing', chase: 'Follow the leader', sling: 'Load on a rope', dock: 'On the water', soar: 'Gliding', launch: 'Rocket launch' };
// plane: the one you're lent; other: the one that flies along (at: where, in meters);
// from: where you start; par: gold, silver, bronze in seconds
export const SPECIALS = [
  { id: 'student', name: 'The Lost Student', kind: 'lead', plane: 'c172', other: 'c172', paint: 'red', who: 'a flying student', at: [-8600, -300], from: [-5600, 5200], to: 'WMR', time: 'golden', weather: 'rain', stars: 1, pay: 7000, par: [250, 330, 450], about: 'First solo flight, bad weather, and no idea where the runway is. Find the red Cessna, fly up beside it and lead it home.' },
  { id: 'thirst', name: 'Thirsty Hornet', kind: 'tank', plane: 'f18', other: 'c130', path: [10500, 15000, 62, 5200, 1500], alt: 1250, kts: 235, time: 'day', stars: 3, pay: 12000, par: [95, 145, 220], about: 'Almost out of fuel, and the carrier is far away. Put your nose into the little basket behind the tanker and hold still.' },
  { id: 'giant', name: 'Portrait of a Giant', kind: 'photo', plane: 'f16', other: 'an225', paint: 'mriya', path: [-1000, 3000, 80, 8500, 3800], alt: 950, kts: 262, time: 'golden', stars: 2, pay: 9500, par: [125, 185, 280], spots: [['From behind', -0.2, 0.3, 1.2], ['Left side', -1.05, 0.08, 0.15], ['From below', -0.1, -0.5, 0.2], ['Right side', 1.05, 0.02, 0.1], ['The nose', 0.66, 0.06, -0.95]], about: 'A magazine wants the Mriya from five sides. Slide into each ring and hold still until the picture is taken.' },
  { id: 'raft', name: 'Man Overboard', kind: 'search', plane: 'c130', at: [14200, -10800], r: 2900, from: [10800, -4600], time: 'morning', who: 'three sailors', stars: 2, pay: 10500, par: [190, 290, 460], about: 'A sailing boat has gone down and there is only a small raft. Search the circle, look for red flares, and drop them a crate.' },
  { id: 'whales', name: 'Whale Watching', kind: 'photo', plane: 'extra', other: 'beluga', paint: 'whale', path: [18500, 18500, 60, 4600, 2600], alt: 520, kts: 158, time: 'day', stars: 2, pay: 8500, par: [115, 175, 270], spots: [['The tail', -0.4, 0.22, 1.0], ['Wing tip', -1.08, 0.08, 0.25], ['The smile', -1.0, 0.03, -0.55], ['From above', 0, 0.55, 0.1], ['Right side', 1.02, 0.06, 0.1]], about: 'The Beluga over the coral sea, and you in a tiny stunt plane beside it. Five pictures, please.' },
  { id: 'leader', name: 'Follow the Leader', kind: 'chase', plane: 'mig29', other: 'f16', paint: 'ember', smoke: [1, 0.42, 0.12], race: 'glacier', from: [-14600, -20300], kts: 345, time: 'golden', stars: 2, pay: 9500, par: [52, 72, 105], about: 'The best display pilot of the islands, orange smoke and a lot of ice. Stay close behind until the ring is full.' },
  { id: 'piggy', name: 'Piggyback', kind: 'photo', plane: 'p51', other: 'an225', paint: 'mriya', rider: 'buran', path: [2000, 9000, 75, 8000, 3600], alt: 800, kts: 215, time: 'golden', stars: 2, pay: 10500, par: [135, 200, 300], spots: [['Both of them', -0.95, 0.24, 0.35], ['The shuttle', -0.62, 0.3, -0.3], ['From above', 0.0, 0.62, 0.35], ['The big one', 0.98, 0.14, -0.6], ['From below', 0.3, -0.45, 0.15]], about: 'This is what the Mriya was made for: carrying a space shuttle on its back. Five pictures from a Mustang, please.' },
  { id: 'climbers', name: 'Mountain Rescue', kind: 'winch', plane: 'h145', spots: [[-6600, -9200], [-7480, -9750]], to: 'P-HUT', from: [-4300, -8000], time: 'morning', who: 'two climbers', stars: 2, pay: 11000, par: [170, 240, 360], about: 'Two climbers are stuck high up on Halden Peak. Hang still above each of them while the winch pulls them up, then land beside Eagle Hut.' },
  { id: 'lamp', name: 'A New Light', kind: 'sling', plane: 'ch47', load: 'lamp', jobs: [{ at: [6832, 5183], to: [5488, 10409], name: 'South Head' }], from: [8000, 4300], time: 'golden', stars: 2, pay: 10500, par: [165, 230, 340], about: 'The old lighthouse at South Head gets a new lamp, and it is far too big for the stairs. Hang it under the Chinook and set it down beside the tower. It swings, so take it easy.' },
  { id: 'canyon', name: 'Cat and Mouse', kind: 'chase', plane: 'p51', other: 'spitfire', paint: 'silver', smoke: [0.95, 0.95, 1], race: 'canyon', from: [-14200, 16400], kts: 232, time: 'day', stars: 3, pay: 12500, par: [48, 66, 95], about: 'A silver Spitfire, a canyon with red walls, and no room for mistakes. Do not let it get away.' },
  { id: 'crater', name: 'Hot Feet', kind: 'winch', plane: 'h145', spots: [[22424, -15576], [21400, -16000]], to: 'EMB', from: [23800, -12600], time: 'morning', who: 'two scientists', stars: 2, pay: 12000, par: [165, 235, 350], about: 'Two scientists stand on the rim of Mount Ember, and their boots are getting soft. Winch them up and bring them to Ember Strip.' },
  { id: 'ice', name: 'Stuck on the Ice', kind: 'sling', plane: 'ch47', load: 'plane', jobs: [{ at: [-19766, -23609], to: [-22040, -20270], name: 'Frostholm' }], from: [-18600, -22300], time: 'morning', stars: 2, pay: 12000, par: [140, 205, 310], about: 'Somebody thought the glacier was a runway. The Cessna is fine, the pilot is cold, and nothing can take off there. Carry the whole plane down to Frostholm.' },
  { id: 'shift', name: 'Night Shift', kind: 'pads', plane: 'h145', list: ['P-RIG'], from: [21700, 4700], time: 'night', wind: 6, stars: 2, pay: 8000, par: [115, 165, 250], about: 'The next crew has to get to the Kraken platform. It is dark, it is windy, and there is a tower right next to the pad.' },
  { id: 'swim', name: 'Fire on Board', kind: 'winch', plane: 'h145', spots: [[11050, 23350], [10420, 22300]], sea: true, to: 'SHIP', from: [13900, 20900], time: 'golden', who: 'the crew of a yacht', stars: 3, pay: 14500, par: [170, 240, 360], about: 'A yacht has burned down and its crew is in two rafts. Pull them out of the water and take them to the Valiant.' },
  { id: 'both', name: 'Half and Half', kind: 'pads', plane: 'v22', list: ['P-RIG', 'P-HOS'], from: [30200, 13600], time: 'morning', stars: 3, pay: 13500, par: [250, 345, 490], about: 'Somebody on the Kraken platform has a broken leg. Land on the rig like a helicopter, fly to the city like a plane, and set the Osprey down on the roof of the hospital.' },
  { id: 'down', name: 'Straight Down', kind: 'pads', plane: 'f35', list: ['SHIP', 'P-RIG'], from: [9200, 25400], time: 'day', stars: 3, pay: 13000, par: [240, 330, 480], about: 'No cables, no catapult. Slow down, press J, and put a supersonic jet down on the deck. Then do it again on an oil rig.' },
  { id: 'roof', name: 'High Rise', kind: 'sling', plane: 'ch47', load: 'box', jobs: [{ at: [9640, -430], to: [11909, -1330], name: 'the tallest tower' }, { at: [9640, -430], to: [11244, -1218], name: 'the tower next door' }], from: [8700, 500], time: 'day', wind: 5, stars: 4, pay: 17000, par: [230, 320, 470], about: 'Two cooling machines have to go up to the roofs of Seabright, and the cranes are gone. The tallest tower is 222 meters high, and the wind blows up there.' },
  { id: 'warm', name: 'Warm Air', kind: 'soar', plane: 'ask21', from: [-14300, 5700], h: 430, climb: 1150, time: 'day', stars: 2, pay: 8000, par: [220, 290, 400], about: 'No engine, and you have to get up to 3,800 feet. Warm air rises under the clouds. The eagles know where, so find them and circle with them.' },
  { id: 'cross', name: 'Cross Country', kind: 'soar', plane: 'ask21', from: [-14300, 7300], h: 560, marks: [], to: 'TAB', time: 'golden', stars: 4, pay: 14000, par: [400, 490, 660], about: 'Across the water to the airfield on top of the mesa, ten kilometers without an engine. Get high first, then go. Whoever is in a hurry has to swim.' },
  { id: 'mail', name: 'Island Mail', kind: 'dock', plane: 'beaver', list: ['W-TRN', 'W-SBY'], from: [23600, 5200], time: 'day', stars: 1, pay: 7500, par: [300, 390, 540], about: 'Two bags of letters for Tern Bay, and a cake for Seabright. No runways needed: come down between the orange buoys and let it float up to the dock.' },
  { id: 'fjord', name: 'Quiet Water', kind: 'dock', plane: 'beaver', list: ['W-RAV'], from: [-4600, -16600], time: 'golden', stars: 2, pay: 9500, par: [150, 200, 290], about: 'The dock at the end of Raven Fjord has walls of rock on every side. The water there is as smooth as a mirror, if you leave it that way.' },
  { id: 'doctor', name: 'Doctor on Floats', kind: 'dock', plane: 'beaver', list: ['W-ALD', 'W-PAL'], from: [-3800, 19400], time: 'night', weather: 'rain', wind: 4, stars: 4, pay: 16000, par: [430, 540, 700], about: 'It rains, it is dark, and somebody at Palm Bay is having a baby. Fetch the doctor at South Beach and hurry. The buoys have lights.' },
  { id: 'clear', name: 'Clear the Sky', kind: 'launch', plane: 'extra', at: [-25100, 16700], pops: [[-420, 170, 260], [380, 240, -340], [160, 420, 480], [-300, 560, -380], [40, 760, 60]], from: [-22700, 15200], time: 'golden', stars: 2, pay: 9500, par: [85, 125, 200], about: 'The countdown has stopped: five weather balloons hang right in the way of the rocket. Pop them all with your little stunt plane. Then get out of the way and enjoy the best seat in the world.' },
  { id: 'silent', name: 'Radio Silence', kind: 'lead', plane: 'spitfire', other: 'spitfire', paint: 'silver', who: 'an old silver Spitfire', at: [-9600, -25000], from: [-10400, -16400], to: 'GLB', time: 'night', stars: 3, pay: 11000, par: [210, 280, 390], about: 'Its radio and its instruments are dead, and it is dark. All you will see is its lights. Bring it to Glacier Bay.' },
  { id: 'night', name: 'Midnight Fill-up', kind: 'tank', plane: 'f22', other: 'c130', path: [-11000, -17800, 100, 4800, 1500], alt: 1750, kts: 235, time: 'night', stars: 4, pay: 17000, par: [105, 160, 240], about: 'The same trick with the lights off, high over the northern sea.' },
  { id: 'gale', name: 'Raft in the Storm', kind: 'search', plane: 'c130', at: [-12400, 15200], r: 2700, from: [-9000, 9000], time: 'golden', weather: 'storm', who: 'the crew of a fishing boat', stars: 4, pay: 18000, par: [210, 320, 500], about: 'Thunder, rain and high waves, and somewhere down there six people in a raft. Hurry.' },
];

// where to land: a helipad, or a spot on the carrier
const spotOf = (id) => {
  const w = DOCKS.find((d) => d.id === id);
  if (w) return { id, name: w.name, x: w.ex, z: w.ez, y: 1, dock: w };
  if (id !== 'SHIP') {
    const a = !PADS.some((p) => p.id === id) && airport(id);
    return a ? { id, name: a.name, x: a.x, z: a.z, y: a.elev, field: true } : PADS.find((p) => p.id === id);
  }
  const [x, z] = CARRIER.at(30, -15);
  return { id, name: CARRIER.name, x, z, y: CARRIER.elev, r: 13 };
};

// ---------- a plane that flies by itself ----------
class Buddy {
  constructor(scene) {
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.model = null;
  }
  async load(id, paint, rider) {
    const kit = await loadPlane(id), up = rider && (await loadPlane(rider));
    this.clear();
    this.extra = 0;
    this.spec = byId[id];
    this.model = new PlaneModel(kit, paintsFor(id).find((p) => p.id === paint) || paintsFor(id)[0]);
    this.scene.add(this.model.group);
    if (!up) return;
    // (Buran on the Mriya: on two short legs in front and a wide one behind)
    this.rider = new PlaneModel(up, null, { simple: true });
    this.rider.group.position.set(0, 9.9, 3);
    this.rider.update(0, { gear: 0, flaps: 0, throttle: 0, engine: 0 });
    for (const k in this.rider.lamps) this.rider.lamps[k].visible = false;
    const leg = (x, z, x2 = x, z2 = z) => part(pipe(0.22, 0.28, 2.4, 10).rotateZ(-Math.atan2(x2 - x, 2.2)).rotateX(Math.atan2(z2 - z, 2.2)), '#c9ced2', (x + x2) / 2, 6.7, (z + z2) / 2);
    this.legs = new THREE.Mesh(mergeGeometries([leg(-1.6, -11, -0.5, -10), leg(1.6, -11, 0.5, -10), leg(-2.6, 11), leg(2.6, 11), leg(-2.6, 11, -2.2, 14), leg(2.6, 11, 2.2, 14)]), Buddy.steel);
    this.model.group.add(this.rider.group, this.legs);
  }
  clear() {
    if (this.rider) this.rider.dispose(), this.legs.geometry.dispose();
    if (this.model) this.model.dispose();
    this.model = this.rider = null;
  }
  put(x, y, z, hdg, kts) {
    this.pos.set(x, y, z);
    Object.assign(this, { hdg, v: kts * KTS, bank: 0, vy: 0, steep: 0.3 });
    this.vel.set(Math.sin(hdg) * this.v, 0, -Math.cos(hdg) * this.v);
    this.pose(0, 1000);
  }
  // steer towards a point
  step(dt, x, y, z, kts) {
    const err = wrap(Math.atan2(x - this.pos.x, -(z - this.pos.z)) - this.hdg), up = Math.max(3, this.v * 0.14);
    this.bank += (clamp(err * 1.7, -this.steep, this.steep) - this.bank) * Math.min(1, dt * 1.6);
    this.hdg += ((9.81 * Math.tan(this.bank)) / this.v) * dt;
    this.vy += (clamp((y - this.pos.y) * 0.35, -up, up) - this.vy) * Math.min(1, dt * 0.9);
    this.v += clamp(kts * KTS - this.v, -5 * dt, 5 * dt);
    this.vel.set(Math.sin(this.hdg) * this.v, this.vy, -Math.cos(this.hdg) * this.v);
    this.pos.addScaledVector(this.vel, dt);
  }
  pose(dt, dist) {
    if (!this.model) return;
    const g = this.model.group;
    g.position.copy(this.pos);
    g.quaternion.setFromEuler(e1.set(Math.asin(clamp(this.vy / this.v, -0.5, 0.5)) + 0.025, -this.hdg, -this.bank - (this.extra || 0), 'YXZ'));
    g.updateMatrixWorld();
    this.model.update(dt, { gear: this.spec.fixedGear ? 1 : 0, flaps: 0, throttle: 0.55, roll: this.bank * 0.4, night: light.night, dist });
  }
  // a spot in its own directions (right, up, back) as a place in the world
  at(x, y, z, out) {
    return out.set(x, y, z).applyQuaternion(this.model.group.quaternion).add(this.pos);
  }
  // does something at p (with some room r) touch it?
  hits(p, r) {
    if (!this.model) return false;
    const d = v1.copy(p).sub(this.pos).applyQuaternion(q1.copy(this.model.group.quaternion).invert()), L = this.model.kit.length, x = Math.abs(d.x) - r, y = Math.abs(d.y) - r, z = Math.abs(d.z) - r;
    if (this.rider && x < 3 && d.y > 0 && d.y < 13 + r && z < 19) return true;
    return (x < L * 0.05 && y < L * 0.06 && z < L * 0.5) || (x < this.model.kit.span * 0.5 && y < L * 0.03 && z < L * 0.1);
  }
}

// ---------- everything these flights put into the world ----------
const DOWN = new THREE.Vector3(0, -1, 0), ROPE = 14;
const RUBBER = '#e8590f', DARK = '#1d2124';
export class Company {
  constructor(scene, { sound, puffs }) {
    Object.assign(this, { scene, sound, puffs });
    this.buddy = new Buddy(scene);
    this.group = new THREE.Group();
    this.group.name = 'specials';
    scene.add(this.group);
    // the ring you have to fly into
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 56), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 0.7), fog: false, transparent: true, opacity: 0.9 }));
    // (a second one grows inside it while you hold still)
    this.fill = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 8, 56), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.6, 3.2), fog: false }));
    this.group.add(this.ring, this.fill);
    const mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), { key: '-target' });
    Buddy.steel = mat;
    // the tanker's hose, from the pod under the wing to the basket. (0, 0, 0) = the pod
    this.basket = new THREE.Vector3(0, -8, 31);
    const line = new THREE.CatmullRomCurve3([[0, -0.1, 1.6], [0, -2.6, 8], [0, -5.4, 17], [0, -7.3, 25], [0, -8, 31]].map((p) => new THREE.Vector3(...p)));
    const open = new THREE.CylinderGeometry(0.66, 0.2, 1.1, 20, 1, true).rotateX(Math.PI / 2);
    this.rig = new THREE.Group();
    this.rig.add(new THREE.Mesh(mergeGeometries([part(pipe(0.42, 0.42, 3.4, 16), '#8b949a', 0, 0, 0, 0, Math.PI / 2), part(pipe(0.42, 0.1, 0.9, 16), '#8b949a', 0, 0, -2.1, 0, -Math.PI / 2), part(box(0.16, 1.2, 1.6), '#8b949a', 0, 0.8, 0), part(new THREE.TubeGeometry(line, 40, 0.075, 7), DARK), part(open, '#d9dcda', 0, -8, 31.3), part(new THREE.TorusGeometry(0.68, 0.06, 8, 26), RUBBER, 0, -8, 31.85)]), mat));
    this.rig.visible = false;
    // the life raft and the people in it
    const man = (x, z, c) => [part(pipe(0.24, 0.27, 0.75, 8), c, x, 0.95, z), part(new THREE.SphereGeometry(0.17, 9, 7), '#c79a78', x, 1.5, z), part(pipe(0.06, 0.06, 0.7, 5), c, x + 0.3, 1.5, z, 0, 0, -0.5)];
    this.raft = new THREE.Mesh(mergeGeometries([part(new THREE.TorusGeometry(2.1, 0.36, 10, 30), RUBBER, 0, 0.2, 0, 0, Math.PI / 2), part(new THREE.TorusGeometry(2.1, 0.3, 10, 30), '#f0b51d', 0, 0.68, 0, 0, Math.PI / 2), part(pipe(2, 2, 0.1, 24), DARK, 0, 0.2, 0), part(pipe(0.05, 0.05, 2.6, 6), '#e6e8e6', -1.4, 1.6, 0.3), part(box(0.05, 0.6, 0.9), RUBBER, -1.4, 2.6, 0.75), ...man(0.9, 0.6, '#d6a21a'), ...man(-0.4, -1, '#2f5d8a'), ...man(0.5, -0.5, RUBBER)]), mat);
    this.raft.scale.setScalar(1.5);
    this.group.add(this.raft);
    // people waiting for the helicopter, and the rope that pulls them up
    const one = (c, up) => [part(pipe(0.15, 0.17, 0.85, 7), DARK, 0, 0.42, 0), part(pipe(0.27, 0.2, 0.7, 8), c, 0, 1.17, 0), part(new THREE.SphereGeometry(0.17, 9, 7), '#e0641e', 0, 1.72, 0), ...[-1, 1].map((s) => part(pipe(0.06, 0.06, 0.66, 5), c, s * (up ? 0.36 : 0.3), up ? 1.72 : 1.1, 0, 0, 0, up ? -s * 0.6 : s * 0.15))];
    this.waits = ['#b3261e', '#2f5d8a', '#d6a21a'].map((c) => {
      const o = new THREE.Group(), m = new THREE.Mesh(mergeGeometries(one(c, true)), mat), r = new THREE.Mesh(this.raft.geometry, mat), sheet = new THREE.Mesh(mergeGeometries([part(box(3.4, 0.06, 2.4), RUBBER, 1.6, 0.05, 1.2)]), mat);
      o.add(m, r, sheet);
      this.group.add(o);
      return { o, m, r, sheet };
    });
    this.rope = new THREE.Mesh(pipe(0.035, 0.035, 1, 6).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 }));
    this.group.add(this.rope);
    // what the Chinook carries: (0, 0, 0) is the ring at the top where the four straps meet
    const straps = (x, y, z) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => strap(a * x, y, b * z));
    const strap = (x, y, z) => { const l = Math.hypot(x, y, z), g = pipe(0.035, 0.035, l, 5).translate(0, -l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(x, y, z).normalize())); return part(g, '#d8d8d2'); };
    const mesh = (list) => { const o = new THREE.Mesh(mergeGeometries(list), mat); o.visible = false; o.castShadow = true; this.group.add(o); return o; };
    this.hangs = {
      box: { H: 5.6, o: mesh([...straps(2, -3, 1.05), part(box(4.4, 2.3, 2.5), '#c7ccd0', 0, -4.25, 0), part(box(4.6, 0.24, 2.7), DARK, 0, -5.48, 0), part(box(4.46, 0.2, 2.56), '#e0641e', 0, -3.3, 0), ...[-1.15, 1.15].flatMap((x) => [part(pipe(0.85, 0.85, 0.16, 24), DARK, x, -3.05, 0), part(pipe(0.2, 0.2, 0.2, 12), '#c7ccd0', x, -3.0, 0)]), ...[-1.5, -0.75, 0, 0.75, 1.5].flatMap((x) => [1, -1].map((s) => part(box(0.5, 1.4, 0.06), '#6d777e', x, -4.35, s * 1.26)))]) },
      lamp: { H: 7.1, o: mesh([...straps(1.1, -2.2, 1.1), part(new THREE.SphereGeometry(0.3, 14, 10), '#c9a23a', 0, -1.75, 0), part(new THREE.ConeGeometry(1.75, 1.3, 20), '#b3261e', 0, -2.65, 0), part(pipe(1.75, 1.75, 0.18, 20), '#e6e8e6', 0, -3.35, 0), part(pipe(1.28, 1.28, 2.2, 20), '#f4e3a0', 0, -4.5, 0), ...Array.from({ length: 10 }, (_, i) => part(box(0.09, 2.2, 0.09), DARK, Math.sin(i * 0.6283) * 1.34, -4.5, Math.cos(i * 0.6283) * 1.34)), part(pipe(1.75, 1.75, 0.2, 20), '#e6e8e6', 0, -5.7, 0), part(pipe(1.4, 1.5, 1.2, 20), '#b3261e', 0, -6.4, 0), part(pipe(1.65, 1.65, 0.14, 20), DARK, 0, -7.02, 0)]) },
      plane: { H: 0, o: mesh([...straps(2.2, -3.1, 0.9)]) },
    };
    this.hang = null;
    this.reset();
  }
  // puts the load on the ground at x, z
  async bring(kind, x, z, floor) {
    const h = this.hangs[kind];
    if (kind === 'plane') {
      const m = (this.towed ||= new PlaneModel(await loadPlane('c172'), paintsFor('c172').find((p) => p.id === 'bush'), { simple: true }));
      m.update(0, { gear: 1, flaps: 0, throttle: 0, engine: 0 });
      for (const k in m.lamps) m.lamps[k].visible = false;
      m.group.position.set(0, -4.05, 0);
      h.o.add(m.group);
      h.H = 4.05 + m.stand.height;
    }
    h.o.visible = true;
    this.hang = Object.assign(h, { p: new THREE.Vector3(x, floor(x, z) + h.H, z), v: new THREE.Vector3(), yaw: 0.6, on: true, up: new THREE.Vector3(0, 1, 0) });
    this.hangPose();
  }
  hangPose() {
    const h = this.hang;
    h.o.position.copy(h.p);
    h.o.quaternion.setFromUnitVectors(v3.set(0, 1, 0), h.up).multiply(q1.setFromAxisAngle(v3.set(0, 1, 0), -h.yaw));
  }
  // the rope from a to b
  line(a, b, thick = 1) {
    const d = v3.copy(b).sub(a), l = Math.max(0.01, d.length());
    this.rope.visible = true;
    this.rope.position.copy(a);
    this.rope.scale.set(thick, l, thick);
    this.rope.quaternion.setFromUnitVectors(DOWN, d.divideScalar(l));
  }
  reset() {
    this.rig.removeFromParent();
    this.buddy.clear();
    this.ring.visible = this.fill.visible = this.rig.visible = this.raft.visible = this.rope.visible = false;
    this.rope.quaternion.identity();
    for (const k in this.hangs) this.hangs[k].o.visible = false;
    this.hang = null;
    for (const w of this.waits) w.o.visible = false;
    for (const o of this.pops || []) o.visible = false;
    this.flare = null;
  }
  showRing(p, q, size, k) {
    this.ring.visible = true;
    this.ring.position.copy(p);
    this.ring.quaternion.copy(q);
    this.ring.scale.setScalar(size);
    this.fill.visible = k > 0;
    this.fill.position.copy(p);
    this.fill.quaternion.copy(q);
    this.fill.scale.setScalar(Math.max(0.01, size * k));
  }
  hideRing() {
    this.ring.visible = this.fill.visible = false;
  }
}

// ---------- the flights ----------
const MEDAL = ['Gold', 'Silver', 'Bronze'], WORTH = [1, 0.6, 0.35];
export class Special {
  constructor(def, company) {
    this.def = def;
    this.c = company;
    this.type = 'special';
    this.title = def.name;
    this.kind = def.kind;
    this.t = this.hold = this.n = 0;
    this.stage = { lead: 'find', tank: 'join', photo: 'join', search: 'search', winch: 'fly', pads: 'fly', dock: 'fly', chase: 'chase', sling: 'pick', soar: 'fly', launch: 'pop' }[def.kind];
    company.reset();
  }
  get other() {
    return this.c.buddy;
  }
  // loads the other plane and says where you start: { x, y, z, hdg, kts, throttle }
  async prepare(g) {
    const d = this.def, b = this.other, spec = byId[d.plane];
    const start = (x, z, tx, tz, h) => {
      const hdg = Math.atan2(tx - x, -(tz - z));
      let y = 0;
      for (let k = 0; k < 2600; k += 130) y = Math.max(y, surfaceAt(x + Math.sin(hdg) * k, z - Math.cos(hdg) * k));
      return { x, z, y: y + h, hdg };
    };
    if (d.kind === 'winch' || d.kind === 'pads' || d.kind === 'dock') {
      this.spots = d.kind === 'winch' ? d.spots.map(([x, z], i) => ({ x, z, y: d.sea ? 0 : surfaceAt(x, z), i, name: `${i + 1} of ${d.spots.length}` })) : d.list.map(spotOf);
      this.goal = d.to ? spotOf(d.to) : null;
      if (d.kind === 'winch') this.spots.forEach((s, i) => {
        const w = this.c.waits[i];
        w.o.visible = true;
        w.o.position.set(s.x, s.y, s.z);
        w.m.position.set(0, d.sea ? 0.5 : 0, 0);
        w.m.visible = true;
        w.r.visible = !!d.sea;
        w.sheet.visible = !d.sea;
      });
      if (d.wind) g.flight.wind.set(d.wind * 0.8, 0, d.wind * 0.6);
      const s = this.spots[0], jet = !spec.heli;
      const at = start(...d.from, s.x, s.z, jet ? 330 : 130);
      return { ...at, y: Math.max(at.y, s.y + 60), kts: spec.floats ? 115 : jet ? 250 : 80, throttle: spec.floats ? 0.65 : jet ? 0.25 : 0.5 };
    }
    if (d.kind === 'launch') {
      // balloons over the pad, twice as big as the lost ones
      const all = (this.c.pops ||= d.pops.map(() => {
        const o = new THREE.Mesh(g.balloons.mesh.geometry, g.balloons.mat);
        o.scale.setScalar(2);
        this.c.group.add(o);
        return o;
      }));
      d.pops.forEach(([x, y, z], i) => ((all[i].visible = true), all[i].position.set(LAUNCH.x + x, LAUNCH.y + y, LAUNCH.z + z)));
      g.rocket.hold = true;
      g.rocket.t = -40;
      return { ...start(...d.from, LAUNCH.x + d.pops[0][0], LAUNCH.z + d.pops[0][2], 170), kts: 185, throttle: 0.85 };
    }
    if (d.kind === 'soar') {
      const m = d.climb ? [-16835, 4530] : [-14796, 9028]; // (the nearest warm air)
      return { ...start(...d.from, ...m, d.h), kts: 62, throttle: 0 };
    }
    if (d.kind === 'sling') {
      const f = g.flight, j = d.jobs[0];
      // (what a load can stand on: the ground, the sea, a ship's deck or a roof)
      this.floor = (x, z) => Math.max(0, f.world.ground(x, z), g.top(x, z));
      await this.c.bring(d.load, ...j.at, this.floor);
      g.drops.has = false; // (the crates stay at home)
      if (d.wind) f.wind.set(d.wind * 0.8, 0, d.wind * 0.6);
      const at = start(...d.from, ...j.at, 90);
      return { ...at, kts: 80, throttle: 0.5 };
    }
    if (d.kind === 'search') {
      // somewhere in the circle, on open water
      const seed = Math.random;
      for (let i = 0; i < 200; i++) {
        const a = seed() * 6.283, r = Math.sqrt(seed()) * d.r * 0.92, x = d.at[0] + Math.sin(a) * r, z = d.at[1] - Math.cos(a) * r;
        if ([[0, 0], [250, 0], [-250, 0], [0, 250], [0, -250]].every(([p, q]) => heightAt(x + p, z + q) < -2)) {
          this.spot = { x, z };
          break;
        }
      }
      this.spot ||= { x: d.at[0], z: d.at[1] };
      this.c.raft.visible = true;
      this.c.raft.position.set(this.spot.x, 0.1, this.spot.z);
      return { ...start(...d.from, ...d.at, 330), kts: spec.approach * 1.7, throttle: 0.5 };
    }
    await b.load(d.other, d.paint, d.rider);
    if (d.kind === 'chase') {
      // the leader flies through the gates of a ring race, so there's always room for you too
      const G = buildRace(RACES.find((r) => r.id === d.race)).gates.map((q) => new THREE.Vector3(q.x, q.y, q.z));
      this.way = new THREE.CatmullRomCurve3(G, false, 'centripetal');
      this.way.arcLengthDivisions = G.length * 24;
      this.len = this.way.getLength();
      this.s = 620;
      const p = this.way.getPointAt(this.s / this.len), a = G[0], hdg = Math.atan2(p.x - a.x, -(p.z - a.z));
      b.put(p.x, p.y, p.z, hdg, d.kts);
      return { x: a.x, y: a.y + 15, z: a.z, hdg, kts: d.kts * 1.12, throttle: clamp((d.kts * 1.12 - spec.slow) / (spec.fast - spec.slow), 0, 1) };
    }
    if (d.kind === 'lead') {
      const [x, z] = d.at;
      this.top = 0; // (high enough to circle here)
      for (let a = 0; a < 6.28; a += 0.4) for (const r of [300, 800, 1300]) this.top = Math.max(this.top, surfaceAt(x + Math.sin(a) * r, z + Math.cos(a) * r));
      b.put(x + 600, this.top + 220, z, 0, b.spec.approach * 1.35);
      b.steep = 0.6;
      this.lost = { x, z };
      return { ...start(...d.from, x, z, 260), kts: spec.approach * 1.5, throttle: 0.6 };
    }
    // a long oval: middle, direction, half its length, half its width
    const [cx, cz, deg, L, W] = d.path, a = (deg * Math.PI) / 180, dx = Math.sin(a), dz = -Math.cos(a), at = (u, v) => [cx + dx * u - dz * v, cz + dz * u + dx * v];
    this.path = [at(-L, 0), at(0, 0), at(L, 0), at(L + W, W * 0.45), at(L + W, W * 1.55), at(L, W * 2), at(0, W * 2), at(-L, W * 2), at(-L - W, W * 1.55), at(-L - W, W * 0.45)];
    this.i = 1;
    const [x, z] = at(-L * 0.75, 0);
    b.put(x, d.alt, z, a, d.kts);
    if (d.kind === 'tank') {
      this.c.rig.position.set(12.5, 1.6, 1);
      this.c.rig.rotation.set(0, 0, 0);
      this.c.rig.visible = true;
      b.model.group.add(this.c.rig);
    }
    const back = d.kind === 'tank' ? 950 : 1500;
    return { x: x - dx * back - dz * 120, y: d.alt - 40, z: z - dz * back + dx * 120, hdg: a, kts: d.kts * 1.25, throttle: clamp((d.kts * 1.2 - spec.slow) / (spec.fast - spec.slow), 0, 1) };
  }
  hint(touch) {
    const d = this.def;
    return { dock: ['Land on the water, between the orange buoys', 'Then let it float up to the platform and stop'], soar: ['Fly to the birds under the cloud and circle with them', touch ? 'Lean the stick to the side and hold it' : 'Hold A or D and stay near the mark'], lead: [`Look for ${d.who} near the orange mark`, 'Fly up beside it so they can see you'], tank: ['Come up slowly behind the tanker', touch ? 'Small moves. The basket is the ring at the end of the hose' : 'Small moves. Put your nose into the ring at the end of the hose'], launch: ['Fly through the five balloons over the launch pad', 'The rocket waits until the sky is clear'], chase: ['Stay close behind the leader', 'Follow the smoke. The ring fills up while you are near'], photo: ['Fly into the orange ring beside the plane', 'Match its speed and hold still for the picture'], search: ['Fly to the circle and look for red flares', 'The raft is small. Stay below 1,500 feet'], winch: ['Fly to the orange mark, then hang still right above it', touch ? 'Stick: forwards, back and turn. Slider: up and down' : 'W S forwards and back   A D turn   Q E sideways   Shift Ctrl up and down'], sling: ['Hang still right above the load', touch ? 'Stick: forwards, back and turn. Slider: up and down' : 'W S forwards and back   A D turn   Q E sideways   Shift Ctrl up and down'], pads: d.plane === 'f35' ? ['Slow down below 270 kts and press J to stop in the air', 'Then W S A D to move and turn, Shift Ctrl up and down'] : ['Fly to the orange mark and land on the H', touch ? 'Slider: up and down' : 'Shift Ctrl up and down, Q E sideways'] }[d.kind];
  }
  // ---------- on the screen ----------
  lines(g) {
    const k = this.def.par.findIndex((t) => this.t < t), time = [['Time', fmtTime(this.t, 1)], [MEDAL[k] || 'No medal', k < 0 ? '' : fmtTime(this.def.par[k]), ['gold', 'silver', 'bronze'][k] || 'warn']], f = g.flight;
    if (this.kind === 'soar') {
      const s = g.soaring, m = this.def.marks && this.def.marks[this.n], ft = (y) => Math.round((y * 3.281) / 10) * 10;
      return [this.def.climb ? ['Climb to', `${ft(this.def.climb).toLocaleString('en-US')} ft`] : m ? ['Fly around', m.name] : ['Land at', airport(this.def.to).name], ...(this.def.climb ? [['Now at', `${ft(f.pos.y).toLocaleString('en-US')} ft`]] : [...(this.far ? [['To go', metres(this.far)], ['You can glide', metres(this.reach), this.reach < this.far ? 'warn' : 'ahead']] : [])]), ...s.lines(f), ...time];
    }
    if (this.kind === 'launch') return [['Balloons', `${this.n} of ${this.def.pops.length}`, this.stage === 'go' ? 'ahead' : ''], ...(this.stage === 'go' ? [g.rocket.t < 0 ? ['Countdown', `${Math.ceil(-g.rocket.t)} s`, 'warn'] : ['Rocket', 'is flying', 'ahead']] : []), ...time];
    if (this.kind === 'search') return [this.stage === 'search' ? ['Search', 'for a red flare'] : ['Drop a crate', 'next to the raft'], ...time];
    if (this.kind === 'winch') return [this.stage === 'home' ? ['Land at', this.goal.name] : this.hold > 0 ? ['Winch', `${Math.round(this.hold * 100)}%`, 'ahead'] : ['Hang above', this.spots[this.n]?.name || ''], ...(this.why ? [['Hint', this.why, 'warn']] : []), ...time];
    if (this.kind === 'sling') return [this.stage === 'pick' ? ['Hang above', 'the load'] : ['Set it down', this.def.jobs[this.n]?.name || ''], ...(this.def.jobs.length > 1 ? [['Delivered', `${this.n} of ${this.def.jobs.length}`]] : []), ...(this.why ? [['Hint', this.why, 'warn']] : []), ...time];
    if (this.kind === 'dock') return [[g.flight.afloat ? 'Float up to' : 'Land at', this.spots[this.n]?.name || ''], ...(this.spots.length > 1 ? [['Stops', `${this.n} of ${this.spots.length}`]] : []), ...time];
    if (this.kind === 'pads') return [['Land on', this.spots[this.n]?.name || ''], ...(this.spots.length > 1 ? [['Landings', `${this.n} of ${this.spots.length}`]] : []), ...time];
    const d = this.other.pos.distanceTo(f.pos);
    if (this.kind === 'chase') return [['Shadow', `${Math.round(this.n)}%`, this.good ? 'ahead' : ''], ['Distance', metres(d), d > 600 ? 'warn' : ''], ...time];
    if (this.kind === 'photo') return [['Pictures', `${this.n} of ${this.def.spots.length}`], ['Next', this.def.spots[this.n]?.[0] || ''], ...time];
    if (this.kind === 'tank') return [this.stage === 'full' ? ['Tanks', 'full'] : this.stage === 'fill' ? ['Filling up', `${Math.round(this.n)}%`, 'ahead'] : ['Basket', d > 500 ? metres(d) : `${Math.round(this.gap || 0)} m ${this.how || ''}`], ...time];
    if (this.stage === 'lead') return [['Lead them to', airport(this.def.to).name], ['Behind you', metres(d), d > 1100 ? 'warn' : ''], ['Speed', `up to ${Math.round((this.other.spec.fast * 0.86) / 5) * 5} kts`, f.speed > this.other.spec.fast * 0.9 ? 'warn' : ''], ...time];
    return [this.stage === 'find' ? ['Find', this.def.who] : ['Fly beside them', this.hold > 0 ? `${Math.round((this.hold / 3) * 100)}%` : metres(d)], ...time];
  }
  get target() {
    if (this.kind === 'soar') {
      // the way to go if you're high enough, and the next rising air if you aren't
      const a = this.end, up = this.g && this.g.soaring.goal(this.g.flight);
      if (!a) return up;
      return this.low && up ? up : { x: a.x, y: (a.elev ?? surfaceAt(a.x, a.z)) + (a.elev === undefined ? 260 : 40), z: a.z, label: a.name };
    }
    if (this.kind === 'launch') {
      const o = this.stage === 'pop' && this.c.pops.find((q) => q.visible);
      return o ? { x: o.position.x, y: o.position.y, z: o.position.z, label: 'Balloon' } : null;
    }
    if (this.kind === 'sling') {
      const j = this.def.jobs[this.n], h = this.c.hang;
      if (!j || !h) return null;
      if (this.stage === 'pick') return { x: h.p.x, y: h.p.y, z: h.p.z, label: 'Load' };
      return { x: j.to[0], y: this.floor(...j.to) + 2, z: j.to[1], label: 'Set it down here' };
    }
    if (this.kind === 'winch' || this.kind === 'pads' || this.kind === 'dock') {
      const s = this.stage === 'home' ? this.goal : this.spots[this.n];
      return s ? { x: s.x, y: s.y + (this.stage === 'home' || this.kind === 'pads' ? 1 : 2), z: s.z, label: s === this.goal || this.kind !== 'winch' ? s.name : 'Here' } : null;
    }
    const b = this.other, a = this.def.to && airport(this.def.to);
    if (this.kind === 'search') return this.stage === 'drop' ? this.drops.goal() : this.inside ? null : { x: this.def.at[0], y: 60, z: this.def.at[1], label: 'Search area' };
    if (this.stage === 'lead') return { x: a.x, y: a.elev + 60, z: a.z, label: a.name };
    if (this.stage === 'find') return { x: this.lost.x, y: this.top + 200, z: this.lost.z, label: 'Last seen here' };
    if (this.mark) return { x: this.mark.x, y: this.mark.y, z: this.mark.z, label: this.kind === 'tank' ? 'Basket' : this.kind === 'lead' ? b.spec.nick : this.def.spots[this.n]?.[0] || '' };
    return { x: b.pos.x, y: b.pos.y, z: b.pos.z, label: b.spec.nick };
  }
  // the circle to search, for the maps
  get area() {
    return this.kind === 'search' && this.stage === 'search' ? { x: this.def.at[0], z: this.def.at[1], r: this.def.r } : null;
  }
  names() {
    const b = this.other;
    if (!b.model || this.stage === 'find' || !this.d || this.d < 120) return [];
    return this.stage === 'lead' ? [{ pos: b.pos, name: b.spec.nick, color: '#ffd08a', info: metres(this.d) }] : [];
  }
  // ---------- every step ----------
  update(dt, g) {
    this.t += dt;
    const f = g.flight, b = this.other;
    if (this.kind === 'soar') return this.soar(dt, g);
    if (this.kind === 'launch') return this.launch(dt, g);
    if (this.kind === 'search') return this.search(dt, g);
    if (this.kind === 'winch') return this.winch(dt, g);
    if (this.kind === 'pads' || this.kind === 'dock') return this.pads(dt, g);
    if (this.kind === 'sling') return this.sling(dt, g);
    this.d = b.pos.distanceTo(f.pos);
    if (this.kind === 'chase') return this.chase(dt, g);
    if (this.kind === 'lead') this.lead(dt, g);
    else {
      const [x, z] = this.path[this.i], q = Math.hypot(x - b.pos.x, z - b.pos.z);
      if (q < b.v * 6) this.i = (this.i + 1) % this.path.length;
      let y = this.def.alt;
      for (const s of [0, 6, 12, 18]) y = Math.max(y, surfaceAt(b.pos.x + b.vel.x * s, b.pos.z + b.vel.z * s) + 380);
      b.step(dt, x, y, z, this.def.kts);
      if (this.kind === 'tank') this.tank(dt, g);
      else this.photo(dt, g);
    }
  }
  lead(dt, g) {
    const f = g.flight, b = this.other, kts = b.spec.approach * 1.35, a = airport(this.def.to);
    if (this.stage === 'lead') {
      // stays a little behind you, and never flies into a hill
      const back = f.forward(v1).setY(0).normalize(), x = f.pos.x - back.x * 70, z = f.pos.z - back.z * 70;
      let y = f.pos.y + 8;
      for (const s of [0, 3, 6, 10]) y = Math.max(y, surfaceAt(b.pos.x + b.vel.x * s, b.pos.z + b.vel.z * s) + 60);
      const ahead = (x - b.pos.x) * Math.sin(b.hdg) - (z - b.pos.z) * Math.cos(b.hdg);
      b.steep = 0.95;
      b.step(dt, x + back.x * 160, y, z + back.z * 160, clamp(f.speed + ahead * 0.35, b.spec.approach * 1.05, b.spec.fast * 0.95));
      if (this.d > 1500 && !this.warned) (this.warned = true), g.toast('Too fast', 'Slow down, they can hardly see you', 'bad');
      if (this.d < 900) this.warned = false;
      if (this.d > 2800) {
        this.stage = 'join';
        this.seen = null;
        this.hold = 0;
        this.lost = { x: b.pos.x, z: b.pos.z };
        this.top = b.pos.y - 200;
        g.toast('They lost sight of you', 'Go back and pick them up', 'bad');
      }
      if (Math.hypot(a.x - b.pos.x, a.z - b.pos.z) < 2300) {
        save.led = (save.led || 0) + 1;
        g.sound.say('Runway in sight. Thank you!');
        this.done(g, 'they can see the runway');
      }
      return;
    }
    // going round in circles, until they see you: then straight on towards home, slowly
    if (this.stage === 'join' && this.d < 900 && !this.seen) {
      const h = Math.atan2(a.x - b.pos.x, -(a.z - b.pos.z)); // (a steady line, about the right way)
      this.seen = { x: b.pos.x + Math.sin(h) * 4e4, z: b.pos.z - Math.cos(h) * 4e4 };
    } else if (this.d > 2500) this.seen = null;
    if (this.seen) {
      let y = Math.max(a.elev + 260, b.pos.y - 20);
      for (const s of [0, 4, 8, 14]) y = Math.max(y, surfaceAt(b.pos.x + b.vel.x * s, b.pos.z + b.vel.z * s) + 130);
      b.steep = 0.45;
      b.step(dt, this.seen.x, y, this.seen.z, b.spec.approach * 1.2);
    } else {
      const an = this.t * ((kts * KTS) / 620) + 1.2;
      b.step(dt, this.lost.x + Math.sin(an) * 620, this.top + 220, this.lost.z - Math.cos(an) * 620, kts);
    }
    if (this.stage === 'find' && this.d < 1500) (this.stage = 'join'), g.toast('There it is', `Fly up beside the ${b.spec.nick}`, 'find');
    this.hold = this.d < 170 ? this.hold + dt : Math.max(0, this.hold - dt);
    this.mark = this.stage === 'join' ? b.pos : null;
    if (this.hold < 3) return;
    this.stage = 'lead';
    this.mark = null;
    g.sound.chime(4);
    g.sound.say('I see you. I will follow you.');
    g.toast('They follow you', `Lead them to ${a.name}. Not too fast`, 'find');
  }
  chase(dt, g) {
    const f = g.flight, b = this.other, d = this.d, kts = this.def.kts * (d > 1100 ? 0.62 : d > 600 ? 0.84 : 1);
    b.v += clamp(kts * KTS - b.v, -14 * dt, 14 * dt);
    this.s += b.v * dt;
    if (this.s < this.len - 20) {
      this.way.getPointAt(this.s / this.len, b.pos);
      this.way.getTangentAt(this.s / this.len, v1);
      const h = Math.atan2(v1.x, -v1.z), lean = clamp(Math.atan((b.v * wrap(h - b.hdg)) / Math.max(1e-3, dt) / 9.81), -1.3, 1.3);
      b.bank += (lean - b.bank) * Math.min(1, dt * 3);
      b.hdg = h;
      b.vel.copy(v1).multiplyScalar(b.v);
      b.vy = b.vel.y;
      // showing off: all the way round, now and then
      const k = (this.t % 13) - 6;
      b.extra = k > 0 && k < 1.5 ? (1 - Math.cos((k / 1.5) * Math.PI)) * Math.PI * (Math.floor(this.t / 13) % 2 ? 1 : -1) : 0;
    } else {
      // out of the last gate: up, and round in circles
      const e = this.end || (this.end = { x: b.pos.x + Math.sin(b.hdg) * 900, y: b.pos.y + 380, z: b.pos.z - Math.cos(b.hdg) * 900, a: b.hdg + Math.PI });
      b.extra = 0;
      b.steep = 1.05;
      e.a += (b.v / 850) * dt;
      b.step(dt, e.x + Math.sin(e.a + 0.35) * 850, Math.max(e.y, surfaceAt(b.pos.x + b.vel.x * 6, b.pos.z + b.vel.z * 6) + 150), e.z - Math.cos(e.a + 0.35) * 850, kts);
    }
    b.pose(0, d);
    const see = v2.copy(b.pos).sub(f.pos).normalize().dot(f.forward(v3)) > 0.55;
    this.good = see && d < 300;
    this.n = clamp(this.n + dt * (this.good ? 100 / 32 : see && d < 600 ? 100 / 80 : -1.2), 0, 100);
    this.c.showRing(b.pos, b.model.group.quaternion, b.model.kit.span * 0.95, this.n / 100);
    if (d < 5000 && (this.smoke = (this.smoke || 0) - dt) < 0) {
      this.smoke = 0.045;
      this.c.puffs.add(b.at(0, 0, b.model.kit.length * 0.55, v2), v1.copy(b.vel).multiplyScalar(0.08), { size: 1.1, grow: 2.2, life: 3.4, color: this.def.smoke, alpha: 0.42, up: 0.1, drag: 0.4 });
    }
    if (d > 1500 && !this.warned) (this.warned = true), g.toast('They are getting away', 'More throttle, follow the smoke', 'bad');
    if (d < 700) this.warned = false;
    if (this.n < 100) return;
    this.c.hideRing();
    g.sound.say('You are good. I could not shake you off.');
    this.done(g, 'like a shadow');
  }
  tank(dt, g) {
    const f = g.flight, b = this.other, rig = this.c.rig, kit = g.model.kit;
    rig.rotation.set(Math.sin(this.t * 0.7) * 0.012, Math.sin(this.t * 0.53) * 0.018, 0);
    rig.updateMatrixWorld();
    b.pose(0, this.d);
    const p = (this.mark ||= new THREE.Vector3()).copy(this.c.basket).applyMatrix4(rig.matrixWorld);
    const probe = v2.set(0, kit.length * 0.05, -kit.cg * 0.92).applyQuaternion(g.model.group.quaternion).add(f.pos), off = v3.copy(p).sub(probe), gap = (this.gap = off.length());
    // which way? seen by the pilot: right, up, forward
    const s = off.clone().applyQuaternion(q1.copy(b.model.group.quaternion).invert());
    this.how = gap < 6 ? '' : Math.abs(s.x) > Math.max(3, Math.abs(s.y)) && Math.abs(s.x) > -s.z * 0.12 ? (s.x > 0 ? 'to the right' : 'to the left') : Math.abs(s.y) > Math.max(2.5, -s.z * 0.12) ? (s.y > 0 ? 'and up' : 'and down') : s.z > 0 ? 'back' : 'ahead';
    this.c.showRing(p, b.model.group.quaternion, gap < 60 ? 2.6 : 2.6 + Math.min(9, (gap - 60) * 0.02), this.stage === 'fill' ? this.n / 100 : 0);
    if (this.stage === 'full') return;
    // a gentle hand, like the landing help: matches the speed and pulls you towards the basket
    if (save.settings.assist && gap < 170 && s.z < 25 && Math.abs(wrap(f.heading - b.hdg)) < 0.5) {
      const near = 1 - gap / 170, want = b.v + clamp(-s.z * 0.22, -7, 14);
      f.speed += (want / KTS - f.speed) * Math.min(1, dt * (0.5 + near));
      const k = Math.min(1, dt * (0.25 + near * 0.9)), side = v1.set(clamp(s.x, -6, 6) * k, clamp(s.y, -6, 6) * k, 0).applyQuaternion(b.model.group.quaternion);
      f.pos.add(side);
    }
    const on = this.stage === 'fill';
    if (!on && gap < 3.2) (this.stage = 'fill'), g.sound.trap(), g.sound.say('Contact', true), g.toast('Contact', 'Hold still', 'find');
    if (on && gap > 11) (this.stage = 'join'), g.toast('Off the hose', `${Math.round(this.n)}% full. Back to the basket`, 'bad');
    if (this.stage !== 'fill') return;
    this.n = Math.min(100, this.n + dt * 5.5);
    if (this.n < 100) return;
    this.stage = 'full';
    save.fueled = (save.fueled || 0) + 1;
    g.sound.say('Full tanks. Have a good flight.');
    this.done(g, 'full tanks');
  }
  photo(dt, g) {
    const f = g.flight, b = this.other, s = this.def.spots[this.n], L = b.model.kit.length;
    b.pose(0, this.d);
    if (!s) return;
    const p = b.at(s[1] * b.model.kit.span * 0.62, s[2] * L, s[3] * L, (this.mark ||= new THREE.Vector3())), R = Math.max(13, L * 0.2), d = p.distanceTo(f.pos);
    // (the same gentle hand)
    if (save.settings.assist && d < R * 2.4 && Math.abs(wrap(f.heading - b.hdg)) < 0.5) f.speed += (b.v / KTS + clamp(((p.x - f.pos.x) * Math.sin(b.hdg) - (p.z - f.pos.z) * Math.cos(b.hdg)) * 0.55, -25, 25) - f.speed) * Math.min(1, dt * 1.1);
    this.hold = d < R ? this.hold + dt : Math.max(0, this.hold - dt * 1.5);
    this.c.showRing(p, b.model.group.quaternion, R, Math.min(1, this.hold / 2));
    if (this.hold < 2) return;
    this.hold = 0;
    this.n++;
    save.photos = (save.photos || 0) + 1;
    g.sound.shutter();
    document.getElementById('flash').classList.remove('on');
    void document.getElementById('flash').offsetWidth;
    document.getElementById('flash').classList.add('on');
    if (this.n < this.def.spots.length) return g.toast('Got it', `${this.n} of ${this.def.spots.length}. Next: ${this.def.spots[this.n][0].toLowerCase()}`);
    this.mark = null;
    this.c.hideRing();
    this.done(g, 'one for the cover');
  }
  // on the ground at the right place?
  isAt(s, g) {
    const p = g.flight.pos;
    return g.flight.onGround && g.flight.speed < 6 && (s.dock ? g.flight.afloat && dockAt(p.x, p.z) === s.dock : s.field ? Math.hypot(p.x - s.x, p.z - s.z) < 750 : s.id === 'SHIP' ? onShip(p.x, p.z) : padAt(p.x, p.z) === s);
  }
  // a glider: up to a height, or around some places and down on a runway
  soar(dt, g) {
    const f = g.flight, d = this.def;
    this.g = g;
    if (d.climb) return void (f.pos.y >= d.climb && this.done(g, `${(Math.round((d.climb * 3.281) / 100) * 100).toLocaleString('en-US')} feet without an engine`));
    const m = d.marks[this.n], a = airport(d.to);
    this.end = m || a;
    this.far = Math.hypot(this.end.x - f.pos.x, this.end.z - f.pos.z);
    // (24 meters forward for every meter down: a careful guess)
    this.reach = Math.max(0, f.pos.y - f.wheels - (m ? surfaceAt(m.x, m.z) + 120 : a.elev + 40)) * 24;
    this.low = this.low ? this.reach < this.far * 1.08 : this.reach < this.far;
    if (m && this.far < 900) {
      this.n++;
      g.sound.chime(3);
      g.toast(m.name, `Now on to ${(d.marks[this.n] || a).name}`, 'find');
    }
    if (!m && f.onGround && f.speed < 28 && this.far < a.len * 0.6 + 200) this.done(g, `down at ${a.name}`);
  }
  pads(dt, g) {
    const s = this.spots[this.n];
    if (!s) return;
    this.hold = this.isAt(s, g) ? this.hold + dt : 0;
    if (this.hold < 1.6) return;
    this.hold = 0;
    this.n++;
    if (s.dock) (save.docks ||= []).includes(s.id) || save.docks.push(s.id);
    if (this.n === this.spots.length) return this.done(g, s.dock ? `tied up at ${s.name}` : `down on ${s.name}`);
    g.sound.chime(3);
    g.toast('Neat', `Now to ${this.spots[this.n].name}`, 'find');
  }
  // pop the balloons, then watch
  launch(dt, g) {
    const f = g.flight, r = g.rocket;
    if (this.stage === 'go') {
      this.t -= dt; // (the clock has stopped)
      if (r.t > 11) this.done(g, 'the rocket is on its way');
      return;
    }
    for (const o of this.c.pops) {
      if (!o.visible || g.crashed || o.position.distanceTo(f.pos) > 200 || g.balloons.way(o.position, f.pos, v1.copy(f.vel).multiplyScalar(-dt)) > g.model.kit.span * 0.5 + 9) continue;
      o.visible = false;
      this.n++;
      g.sound.pop();
      for (let i = 0; i < 16; i++) g.puffs.add(o.position, v1.randomDirection().multiplyScalar(9 + Math.random() * 12), { size: 0.8, grow: 3, life: 1.1, color: i % 2 ? [0.86, 0.3, 0.08] : [0.85, 0.85, 0.85], alpha: 0.5, drag: 2.3 });
      if (this.n < this.def.pops.length) g.toast('Pop!', `${this.n} of ${this.def.pops.length}`);
    }
    if (this.n < this.def.pops.length) return;
    this.stage = 'go';
    r.hold = false;
    if (r.t < -12.5) r.t = -12.5;
    g.sound.chime(4);
    g.toast('The sky is clear', 'The countdown goes on. Get away from the tower!', 'find');
  }
  winch(dt, g) {
    const f = g.flight, s = this.spots[this.n], rope = this.c.rope;
    this.why = '';
    if (this.stage === 'home') {
      rope.visible = false;
      this.hold = this.isAt(this.goal, g) ? this.hold + dt : 0;
      if (this.hold > 1) this.done(g, 'everybody is safe');
      return;
    }
    // orange smoke, so you can see where
    const far = Math.hypot(s.x - f.pos.x, s.z - f.pos.z);
    if ((this.smoke = (this.smoke || 0) - dt) < 0 && far < 5000 && far > 45) (this.smoke = 0.14), this.c.puffs.add(v1.set(s.x + 5, s.y + 0.6, s.z + 4), v2.set(2 + Math.random(), 3.4 + Math.random(), 1), { size: 0.7, grow: 1.9, life: 4.5, color: [0.95, 0.3, 0.06], alpha: 0.5, up: 0.3, drag: 0.2, floor: s.y });
    const w = this.c.waits[s.i], hook = g.model.spot('winch', v1), d = Math.hypot(hook.x - s.x, hook.z - s.z), h = f.pos.y - f.wheels - s.y, near = d < 60 && h < 80;
    const ok = d < (save.settings.assist ? 9 : 5.5) && h > 3.5 && h < 26 && f.speed < 9;
    if (near && !ok) this.why = h >= 26 ? 'lower' : h <= 3.5 ? 'higher' : f.speed >= 9 ? 'stop' : d > 9 ? `${Math.round(d)} m away` : '';
    // (with landing help it slides over them by itself)
    if (save.settings.assist && ok && f.hover && !f.onGround) (f.pos.x += (s.x - hook.x) * Math.min(1, dt * 0.9)), (f.pos.z += (s.z - hook.z) * Math.min(1, dt * 0.9));
    this.hold = ok ? Math.min(1, this.hold + dt / 5) : Math.max(0, this.hold - dt / 4);
    // the rope goes down, and comes up again with somebody on it
    const down = this.hold < 0.45 ? this.hold / 0.45 : 1 - (this.hold - 0.45) / 0.55, len = Math.max(0.3, (hook.y - s.y - 1.9) * down);
    rope.visible = this.hold > 0;
    rope.position.copy(hook);
    rope.scale.set(1, len, 1);
    if (this.hold >= 0.45) w.m.position.set(hook.x - s.x, hook.y - len - 1.9 - s.y, hook.z - s.z);
    else w.m.position.set(0, this.def.sea ? 0.5 : 0, 0);
    if (this.hold < 1) return;
    this.hold = 0;
    w.m.visible = rope.visible = false;
    save.winched = (save.winched || 0) + 1;
    g.sound.chime(4);
    this.n++;
    if (this.n < this.spots.length) return g.toast('On board', 'Now the next one', 'find');
    this.stage = 'home';
    g.sound.say('Everybody on board');
    g.toast('Everybody on board', `Take them to ${this.goal.name}`, 'find');
  }
  // a heavy load on a rope: pick it up, carry it, set it down in the ring
  sling(dt, g) {
    const f = g.flight, c = this.c, h = c.hang, j = this.def.jobs[this.n], easy = save.settings.assist;
    this.why = '';
    if (!j || !h) return void (this.look = 0);
    const hook = g.model.spot('sling', v1), by = this.stage === 'pick' ? [h.p.x, h.p.z] : j.to, far = Math.hypot(by[0] - f.pos.x, by[1] - f.pos.z);
    this.look = (this.look || 0) + ((far < 160 ? 1 : this.stage === 'carry' ? 0.3 : 0) - (this.look || 0)) * Math.min(1, dt * 1.1);
    if (this.stage === 'pick') {
      const dx = h.p.x - hook.x, dz = h.p.z - hook.z, d = Math.hypot(dx, dz), up = hook.y - h.p.y, ok = d < (easy ? 8 : 5) && up > 0.6 && up < ROPE - 0.5 && f.speed < 9;
      if (d < 60 && up < 70 && !ok) this.why = d >= (easy ? 8 : 5) ? `${Math.round(d)} m away` : up >= ROPE - 0.5 ? 'lower' : up <= 0.6 ? 'higher' : 'stop';
      if (easy && ok && f.hover && !f.onGround) (f.pos.x += dx * Math.min(1, dt * 0.9)), (f.pos.z += dz * Math.min(1, dt * 0.9));
      this.hold = ok ? Math.min(1, this.hold + dt / 2) : Math.max(0, this.hold - dt);
      if (this.hold > 0) c.line(hook, v2.copy(hook).lerp(h.p, this.hold), 1.8);
      else c.rope.visible = false;
      if (this.hold < 1) return;
      this.hold = 0;
      this.stage = 'carry';
      f.load = 1;
      h.v.set(0, 0, 0);
      g.sound.trap();
      g.sound.say('Load is on the hook');
      return g.toast('On the hook', `Carry it to ${j.name}. Gently, it swings`, 'find');
    }
    // the load is a weight on a string
    const ox = h.p.x, oz = h.p.z;
    h.v.y -= 9.81 * dt;
    const air = Math.min(1, dt * (easy ? 0.55 : 0.28));
    h.v.x += (f.vel.x - h.v.x) * air;
    h.v.z += (f.vel.z - h.v.z) * air;
    h.p.addScaledVector(h.v, dt);
    const d = v2.copy(h.p).sub(hook), l = d.length();
    if (l > ROPE) {
      d.divideScalar(l);
      h.p.copy(hook).addScaledVector(d, ROPE);
      const out = (h.v.x - f.vel.x) * d.x + (h.v.y - f.vel.y) * d.y + (h.v.z - f.vel.z) * d.z;
      if (out > 0) h.v.addScaledVector(d, -out);
    }
    let low = this.floor(h.p.x, h.p.z), bottom = h.p.y - h.H;
    if (bottom < low - 2.5) {
      // against a wall
      (h.p.x = ox), (h.p.z = oz);
      this.bump(g, Math.hypot(h.v.x, h.v.z));
      h.v.x *= -0.35;
      h.v.z *= -0.35;
      low = this.floor(ox, oz);
      bottom = h.p.y - h.H;
    }
    h.on = bottom <= low + 0.02;
    if (h.on) {
      if (h.v.y < -5.5) this.bump(g, -h.v.y);
      h.p.y = low + h.H;
      h.v.y = Math.max(0, h.v.y);
      const drag = Math.exp(-9 * dt);
      h.v.x *= drag;
      h.v.z *= drag;
    }
    // (with landing help the last meters are slow, so nothing breaks)
    const free = bottom - low;
    if (easy && f.hover && free < 16) f.hover.up = Math.max(f.hover.up, -1.6 - Math.max(0, free) * 0.4);
    h.yaw += wrap(f.heading - h.yaw) * Math.min(1, dt * (h.on ? 0 : 0.5));
    h.up.lerp(h.on ? v3.set(0, 1, 0) : v3.copy(hook).sub(h.p).normalize(), Math.min(1, dt * 6)).normalize();
    c.hangPose();
    c.line(hook, h.p, 1.8);
    // the ring on the ground
    const tx = j.to[0], tz = j.to[1], away = Math.hypot(h.p.x - tx, h.p.z - tz), R = easy ? 9 : 6.5, ty = this.floor(tx, tz);
    c.showRing(v2.set(tx, ty + 0.5, tz), q1.setFromAxisAngle(v3.set(1, 0, 0), Math.PI / 2), R, this.hold);
    if (away < 90) this.why = away > R ? `${Math.round(away)} m to go` : !h.on ? (free > 5 ? 'lower' : 'gently') : '';
    if (easy && away < R * 2.2 && f.hover && f.speed < 14) (f.pos.x += (tx - h.p.x) * Math.min(1, dt * 0.35)), (f.pos.z += (tz - h.p.z) * Math.min(1, dt * 0.35));
    this.hold = h.on && away < R ? Math.min(1, this.hold + dt / 0.9) : 0;
    if (this.hold < 1) return;
    this.hold = 0;
    f.load = 0;
    c.hideRing();
    c.rope.visible = false;
    h.up.set(0, 1, 0);
    c.hangPose();
    save.slung = (save.slung || 0) + 1;
    this.n++;
    g.sound.chime(4);
    if (this.n === this.def.jobs.length) return this.done(g, 'not a scratch');
    // the next one stands where the first one was
    const next = this.def.jobs[this.n];
    this.stage = 'pick';
    g.sound.say('Load is down. Come back for the next one.');
    g.toast('Load is down', 'Now the next one', 'find');
    c.bring(this.def.load, ...next.at, this.floor);
  }
  bump(g, v) {
    if (this.t < (this.sore || 0) || v < 3) return;
    this.sore = this.t + 3;
    this.t += 8;
    g.jolt(0.5);
    g.toast('Careful!', 'The load got a knock: 8 seconds on top', 'bad');
  }
  search(dt, g) {
    const f = g.flight, s = this.spot, d = (this.d = Math.hypot(s.x - f.pos.x, s.z - f.pos.z));
    this.inside = Math.hypot(this.def.at[0] - f.pos.x, this.def.at[1] - f.pos.z) < this.def.r * 0.9;
    this.flares(dt, g, d);
    if (this.stage !== 'search' || d > 850 || f.pos.y > 620) return;
    this.stage = 'drop';
    g.sound.chime(5);
    g.toast('There they are!', `Drop a crate as close to the raft as you can`, 'find');
    this.drops = g.drops.call([{ id: 'raft', name: 'Life raft', who: this.def.who, x: s.x, z: s.z, sea: true }], 1);
  }
  // red flares go up from the raft, one after the other; from close by there's orange smoke too
  flares(dt, g, d) {
    const P = this.c.puffs, s = this.spot, r = Math.random;
    this.fire = (this.fire ?? 2) - dt;
    if (this.fire < 0) (this.fire = 7.5), (this.c.flare = { p: new THREE.Vector3(s.x, 3, s.z), v: new THREE.Vector3((r() - 0.5) * 6, 74, (r() - 0.5) * 6), t: 0 });
    const q = this.c.flare;
    if (q && d < 7000) {
      q.t += dt;
      q.v.y += (q.t < 2.4 ? -20 : -4.5 - q.v.y) * dt * (q.t < 2.4 ? 1 : 1.4);
      q.p.addScaledVector(q.v, dt);
      if (q.t > 7 || q.p.y < 1) this.c.flare = null;
      else {
        const far = 1 + d / 900;
        P.add(q.p, v2.set(0, 0, 0), { size: 2.6 * far, grow: 1, life: 0.14, color: [1, 0.2, 0.1], alpha: 0.95, glow: true });
        if ((q.s = (q.s || 0) - dt) < 0) (q.s = 0.09), P.add(q.p, v2.set(2, 0.3, 1), { size: 1.2 * Math.sqrt(far), grow: 1.6, life: 3.2, color: [0.85, 0.45, 0.4], alpha: 0.4, up: 0.1, drag: 0.3 });
      }
    }
    if (d < 2600 && (this.smoke = (this.smoke || 0) - dt) < 0) (this.smoke = 0.15), P.add(v1.set(s.x + 3, 1.2, s.z), v2.set(2.2 + r(), 3 + r(), 1 + r()), { size: 0.8, grow: 2, life: 4.5, color: [0.95, 0.3, 0.06], alpha: 0.5, up: 0.3, drag: 0.2, floor: 0 });
  }
  // moves what can be seen; also while the results are shown
  show(dt, g) {
    const b = this.other;
    if (b.model) b.pose(dt, g.camera.position.distanceTo(b.pos));
    if (this.def.sea) for (const w of this.c.waits) if (w.o.visible) (w.o.position.y = 0.15 + Math.sin(performance.now() / 900 + w.o.position.x) * 0.3), (w.r.rotation.z = Math.sin(performance.now() / 800) * 0.07);
    if (this.c.raft.visible) {
      const t = performance.now() / 1000;
      this.c.raft.position.y = 0.15 + Math.sin(t * 1.1) * 0.35;
      this.c.raft.rotation.set(Math.sin(t * 0.9) * 0.08, t * 0.05, Math.sin(t * 1.3) * 0.08);
    }
  }
  event() {}
  // (the crate is down: drops.js)
  crate(c, g) {
    if (!c.ok) return g.toast(c.word, `${c.what}. Try another one`);
    save.rescued = (save.rescued || 0) + 1;
    g.sound.say('Crate received. They are safe.');
    this.done(g, `the crate is ${c.what.replace('from the middle', 'from the raft')}`);
  }
  done(g, what) {
    const s = this.t, k = this.def.par.findIndex((x) => s <= x), id = 'spec-' + this.def.id, had = save.medals[id] ?? 9, rows = [];
    const record = !save.best[id] || s < save.best[id];
    if (record) save.best[id] = s;
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, WORTH[k] - (WORTH[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * WORTH[k] * 0.14) / 50) * 50;
      if (first) rows.push([MEDAL[k] + ' medal', first]);
      rows.push(['Pay', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['Pay', (total = 500)]);
    save.flights++;
    g.finish({ ok: true, title: k >= 0 ? MEDAL[k] + ' medal' : 'Done', sub: `${this.def.name}: ${what}`, rows, total, medal: k, time: s, record, times: this.def.par, again: true });
  }
}
