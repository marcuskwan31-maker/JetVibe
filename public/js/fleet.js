// Every plane you can fly: what it is, what it costs and how it handles.
// Speeds are in knots. The real numbers (facts) are only shown in the hangar; the flying numbers
// are tuned for a 65 km map, so everything handles a bit more eagerly than the real thing.
//   slow / fast  the speed it settles at with the throttle closed / fully open
//   stall        below this it sinks and the nose drops        rotate  lifts off from here
//   approach     a good landing speed
//   turn         [pitch, roll, yaw] in radians per second at full control
//   ease         how quickly it answers (big planes are lazy)
//   push         how fast it gains speed in the air (kts per second, at most), thrust on the ground (m/s2)
//   runway       the shortest runway it may use (m)
//   pay          what it earns per km and unit of work, compared to a small plane
//   high         looks down on it more from behind (a flying wing is only a line from the back)
//   hull, tank   a flying boat: how deep its belly is (m) and how much water it scoops up (t), see fires.js
//   floats       stands on two floats: how high it sits above the water (m); it can land on the sea (docks.js)
//   deck         strong enough for the aircraft carrier: a hook at the back, and a catapult at the front (carrier.js)
//   heli         no wings at all: always flies the way hover.js does it
//   tilt         its rotors turn from up to forwards (V-22)
//   vtol         can stand still in the air when you want (J), and land straight down
//   big          its hold is so large that it gets the oversize freight
//   crates       how many crates with parachutes it drops (drops.js)
//   glide        no engines at all: how steeply it comes down (1 = like the others with a dead engine)
//   calm         a big helicopter: how quickly it turns and gets going (1 = like the small one)
//   arms         practice bombs and how many it carries (weapons.js), only for the target ranges
export const CLASSES = {
  light: { name: 'Light aircraft', short: 'Light' },
  glider: { name: 'Glider', short: 'Glider' },
  float: { name: 'Floatplane', short: 'Floatplane' },
  warbird: { name: 'Warbird', short: 'Warbird' },
  fighter: { name: 'Fighter', short: 'Fighter' },
  airliner: { name: 'Airliner', short: 'Airliner' },
  heavy: { name: 'Heavy transport', short: 'Heavy' },
  supersonic: { name: 'Supersonic', short: 'Supersonic' },
  bomber: { name: 'Bomber', short: 'Bomber' },
  fire: { name: 'Water bomber', short: 'Firefighter' },
  cargo: { name: 'Tactical transport', short: 'Transport' },
  attack: { name: 'Attack jet', short: 'Attack' },
  tilt: { name: 'Tiltrotor', short: 'Tiltrotor' },
  heli: { name: 'Helicopter', short: 'Helicopter' },
  stunt: { name: 'Aerobatic plane', short: 'Aerobatic' },
  bizjet: { name: 'Business jet', short: 'Business jet' },
  shuttle: { name: 'Space shuttle', short: 'Shuttle' },
};

export const FLEET = [
  {
    id: 'c172', name: 'Cessna 172', nick: 'Skyhawk', maker: 'Cessna', year: 1956, cls: 'light', price: 0, cockpit: 'light', engine: 'piston', engines: 1,
    about: 'The most-built plane in history. Slow, honest and happy on any strip you can find.',
    facts: { 'Length': '8.3 m', 'Wingspan': '11.0 m', 'Real top speed': '163 kts', 'Seats': '4' },
    slow: 48, fast: 132, stall: 46, rotate: 54, approach: 62, turn: [0.85, 1.45, 0.4], ease: 6, push: 7, thrust: 3.4, runway: 400, fixedGear: true, grass: true, deck: true, crates: 2, pax: 3, cargo: 0.3, pay: 1.5,
  },
  {
    id: 'ask21', name: 'Schleicher ASK 21', nick: 'ASK 21', maker: 'Alexander Schleicher', year: 1979, cls: 'glider', price: 14000, cockpit: 'light', engine: 'wind', engines: 0,
    about: 'No engine, no fuel, no noise. A winch pulls it up like a kite, and after that you fly on warm air: look for birds that circle under a cloud, and circle with them.',
    facts: { 'Length': '8.4 m', 'Wingspan': '17.0 m', 'Glides': '34 m for every meter down', 'Seats': '2' },
    slow: 40, fast: 118, stall: 35, rotate: 42, approach: 54, turn: [1.5, 2.6, 0.9], ease: 5, push: 9, thrust: 7, runway: 350, fixedGear: true, grass: true, glider: true, glide: 0.34, pax: 1, cargo: 0, pay: 1,
  },
  {
    id: 'stearman', name: 'Boeing-Stearman PT-17', nick: 'Stearman', maker: 'Stearman', year: 1940, cls: 'light', price: 24000, cockpit: 'light', engine: 'radial', engines: 1,
    about: 'Two wings, two open seats and the wind in your face. Thousands of pilots learned to fly in this one, and it still likes nothing better than a loop over a meadow.',
    facts: { 'Length': '7.5 m', 'Wingspan': '9.8 m', 'Real top speed': '108 kts', 'Seats': '2' },
    slow: 46, fast: 124, stall: 44, rotate: 50, approach: 60, turn: [1.2, 1.95, 0.55], ease: 7, push: 11, thrust: 3.9, runway: 350, fixedGear: true, grass: true, tail: 0.2, crates: 2, pax: 1, cargo: 0.2, pay: 1.75,
  },
  {
    id: 'f16', name: 'F-16 Fighting Falcon', nick: 'Viper', maker: 'General Dynamics', year: 1978, cls: 'fighter', price: 0, cockpit: 'fighter', engine: 'burner', engines: 1,
    about: 'One engine, a bubble canopy and nine g on tap. The classic all-rounder, and yours from the first day.',
    facts: { 'Length': '15.1 m', 'Wingspan': '10.0 m', 'Real top speed': 'Mach 2.0', 'Crew': '1' },
    slow: 128, fast: 680, stall: 108, rotate: 132, approach: 150, turn: [1.25, 2.8, 0.45], ease: 8, push: 60, thrust: 10.5, runway: 700, deck: true, pax: 0, cargo: 1, pay: 1.35, arms: { bomb: 4 },
  },
  {
    id: 'spitfire', name: 'Spitfire Mk IX', nick: 'Spitfire', maker: 'Supermarine', year: 1942, cls: 'warbird', price: 30000, cockpit: 'light', engine: 'merlin', engines: 1,
    about: 'Elliptical wings and a V12 that everybody on the ground looks up for. Dances through low valleys.',
    facts: { 'Length': '9.1 m', 'Wingspan': '11.2 m', 'Real top speed': '354 kts', 'Crew': '1' },
    slow: 78, fast: 352, stall: 72, rotate: 82, approach: 95, turn: [1.45, 2.7, 0.5], ease: 8, push: 26, thrust: 6, runway: 450, grass: true, deck: true, tail: 0.235, pax: 0, cargo: 0.3, pay: 2.1,
  },
  {
    id: 'p51', name: 'P-51D Mustang', nick: 'Mustang', maker: 'North American', year: 1944, cls: 'warbird', price: 42000, cockpit: 'light', engine: 'merlin', engines: 1,
    about: 'Square wings, a glass bubble and enough fuel to cross a continent. In a straight line it leaves every other propeller plane behind.',
    facts: { 'Length': '9.8 m', 'Wingspan': '11.3 m', 'Real top speed': '383 kts', 'Crew': '1' },
    slow: 82, fast: 386, stall: 76, rotate: 88, approach: 102, turn: [1.3, 2.5, 0.48], ease: 7.5, push: 28, thrust: 6.2, runway: 500, grass: true, tail: 0.2, pax: 0, cargo: 0.3, pay: 2.3,
  },
  {
    id: 'extra', name: 'Extra 330', nick: 'Extra', maker: 'Extra Aircraft', year: 1997, cls: 'stunt', price: 55000, cockpit: 'light', engine: 'piston', engines: 1,
    about: 'Made for one thing: aerobatics. It rolls all the way round in a second and a half, and flies upside down just as happily.',
    facts: { 'Length': '7.0 m', 'Wingspan': '8.0 m', 'Real top speed': '220 kts', 'Load': '±10 g' },
    slow: 58, fast: 226, stall: 54, rotate: 62, approach: 78, turn: [2.1, 4.3, 0.85], ease: 11, push: 19, thrust: 6, runway: 350, fixedGear: true, grass: true, tail: 0.17, pax: 1, cargo: 0.1, pay: 1.7,
  },
  {
    id: 'beaver', name: 'DHC-2 Beaver', nick: 'Beaver', maker: 'de Havilland Canada', year: 1948, cls: 'float', price: 62000, cockpit: 'light', engine: 'radial', engines: 1,
    about: 'The bush plane of the north. It lands on lakes and bays as happily as on runways, and brings the mail to places that have never seen a road.',
    facts: { 'Length': '9.2 m', 'Wingspan': '14.6 m', 'Real top speed': '137 kts', 'Seats': '7' },
    slow: 50, fast: 150, stall: 46, rotate: 53, approach: 64, turn: [0.95, 1.4, 0.42], ease: 5.5, push: 10, thrust: 3.9, runway: 350, grass: true, floats: 1.8, crates: 2, pax: 6, cargo: 0.7, pay: 2.5,
  },
  {
    id: 'dc3', name: 'Douglas DC-3', nick: 'DC-3', maker: 'Douglas', year: 1936, cls: 'airliner', price: 72000, cockpit: 'airliner', engine: 'radial', engines: 2,
    about: 'The plane that taught the world to fly. Two big round engines, a wheel under the tail, and it still works for a living after 90 years.',
    facts: { 'Length': '19.7 m', 'Wingspan': '29.0 m', 'Real cruise': '180 kts', 'Seats': '28' },
    slow: 62, fast: 212, stall: 58, rotate: 74, approach: 84, turn: [0.72, 1.12, 0.3], ease: 4.2, push: 12, thrust: 4.2, runway: 650, grass: true, tail: 0.2, crates: 4, pax: 28, cargo: 3, pay: 2.9,
  },
  {
    id: 'b737', name: 'Boeing 737-800', nick: '737', maker: 'Boeing', year: 1998, cls: 'airliner', price: 90000, cockpit: 'airliner', engine: 'fan', engines: 2,
    about: 'The workhorse of the short hop. Opens up passenger contracts at nearly every airport on the islands.',
    facts: { 'Length': '39.5 m', 'Wingspan': '35.8 m', 'Real cruise': '453 kts', 'Seats': '189' },
    slow: 122, fast: 478, stall: 108, rotate: 130, approach: 140, turn: [0.5, 0.95, 0.2], ease: 3.2, push: 15, thrust: 5.2, runway: 1150, pax: 189, cargo: 20, pay: 4.2,
  },
  {
    id: 'h145', name: 'Airbus H145', nick: 'H145', maker: 'Airbus Helicopters', year: 2014, cls: 'heli', price: 120000, cockpit: 'heli', engine: 'rotor', engines: 2,
    about: 'Goes straight up, stands still in the air and lands on a roof. Mountain rescue teams all over the world fly it.',
    facts: { 'Length': '13.6 m', 'Rotor': '10.8 m', 'Real top speed': '132 kts', 'Seats': '10' },
    slow: 0, fast: 150, stall: 0, rotate: 0, approach: 45, turn: [1, 1.6, 0.6], ease: 5, push: 8, thrust: 4, runway: 0, heli: true, high: 1.45, fixedGear: true, grass: true, deck: true, pax: 9, cargo: 1, pay: 3,
  },
  {
    id: 'cl415', name: 'Canadair CL-415', nick: 'SuperScooper', maker: 'Canadair', year: 1994, cls: 'fire', price: 140000, cockpit: 'airliner', engine: 'turboprop', engines: 2,
    about: 'A flying boat that fights forest fires. It touches the sea, scoops up six tonnes of water in seconds and drops it on the flames.',
    facts: { 'Length': '19.8 m', 'Wingspan': '28.6 m', 'Real cruise': '180 kts', 'Water tank': '6.1 t' },
    slow: 66, fast: 236, stall: 60, rotate: 76, approach: 86, turn: [0.85, 1.35, 0.32], ease: 5, push: 14, thrust: 4.6, runway: 700, grass: true, hull: 1.64, tank: 6.1, pax: 8, cargo: 3, pay: 3.4,
  },
  {
    id: 'a10', name: 'A-10 Thunderbolt II', nick: 'Warthog', maker: 'Fairchild Republic', year: 1977, cls: 'attack', price: 175000, cockpit: 'fighter', engine: 'fan', engines: 2,
    about: 'Slow, ugly and nearly impossible to break. Straight wings let it turn on the spot, down between the hills.',
    facts: { 'Length': '16.3 m', 'Wingspan': '17.5 m', 'Real top speed': '381 kts', 'Crew': '1' },
    slow: 104, fast: 396, stall: 84, rotate: 106, approach: 120, turn: [1.3, 2.1, 0.5], ease: 7, push: 24, thrust: 7, runway: 600, grass: true, pax: 0, cargo: 1.2, pay: 1.9, arms: { bomb: 10 },
  },
  {
    id: 'c130', name: 'C-130J Hercules', nick: 'Hercules', maker: 'Lockheed Martin', year: 1999, cls: 'cargo', price: 210000, cockpit: 'airliner', engine: 'turboprop', engines: 4,
    about: 'Four propellers, short rough strips and a ramp at the back. Crates roll out of it in flight and float down on parachutes.',
    facts: { 'Length': '29.8 m', 'Wingspan': '40.4 m', 'Real cruise': '348 kts', 'Cargo': '19 t' },
    slow: 88, fast: 372, stall: 78, rotate: 98, approach: 110, turn: [0.6, 1.0, 0.24], ease: 3.4, push: 13, thrust: 5, runway: 850, grass: true, crates: 6, pax: 92, cargo: 20, pay: 4.6,
  },
  {
    id: 'g650', name: 'Gulfstream G650', nick: 'Gulfstream', maker: 'Gulfstream', year: 2012, cls: 'bizjet', price: 230000, cockpit: 'airliner', engine: 'fan', engines: 2,
    about: 'For people who hate waiting. Faster than any airliner, happy with a short runway, and every passenger is very important.',
    facts: { 'Length': '30.4 m', 'Wingspan': '30.4 m', 'Real top speed': '530 kts', 'Seats': '19' },
    slow: 108, fast: 562, stall: 94, rotate: 116, approach: 124, turn: [0.72, 1.4, 0.26], ease: 4.4, push: 24, thrust: 6.6, runway: 1050, pax: 19, cargo: 2, pay: 5.1,
  },
  {
    id: 'f14', name: 'F-14 Tomcat', nick: 'Tomcat', maker: 'Grumman', year: 1974, cls: 'fighter', price: 245000, cockpit: 'fighter', engine: 'burner', engines: 2,
    about: 'Wings that move: wide open for the carrier, folded back like an arrow when it goes fast. Watch them swing at 400 knots.',
    facts: { 'Length': '19.1 m', 'Wingspan': '19.5 m, or 11.6 m swept', 'Real top speed': 'Mach 2.3', 'Crew': '2' },
    slow: 112, fast: 715, stall: 90, rotate: 118, approach: 130, turn: [1.3, 2.3, 0.48], ease: 7.5, push: 62, thrust: 11.8, runway: 600, deck: true, pax: 0, cargo: 1.4, pay: 1.55, arms: { bomb: 4 },
  },
  {
    id: 'f18', name: 'F/A-18E Super Hornet', nick: 'Super Hornet', maker: 'Boeing', year: 1999, cls: 'fighter', price: 260000, cockpit: 'fighter', engine: 'burner', engines: 2,
    about: 'Built for the aircraft carrier: strong legs, a big hook and wings that still hold it up when it flies slowly.',
    facts: { 'Length': '18.3 m', 'Wingspan': '13.6 m', 'Real top speed': 'Mach 1.6', 'Crew': '1' },
    slow: 112, fast: 640, stall: 92, rotate: 120, approach: 134, turn: [1.4, 2.7, 0.5], ease: 8.5, push: 58, thrust: 11.5, runway: 600, deck: true, pax: 0, cargo: 1.4, pay: 1.55, arms: { bomb: 6 },
  },
  {
    id: 'ch47', name: 'Boeing CH-47 Chinook', nick: 'Chinook', maker: 'Boeing', year: 1962, cls: 'heli', price: 275000, cockpit: 'heli', engine: 'rotor', engines: 2,
    about: 'Two rotors that turn opposite ways, and strong enough to carry another helicopter on a rope. Faster than most small ones, too.',
    facts: { 'Length': '15.5 m', 'Rotors': '2 x 18.3 m', 'Real top speed': '170 kts', 'Lifts': '12 t' },
    slow: 0, fast: 172, stall: 0, rotate: 0, approach: 45, turn: [0.8, 1.3, 0.5], ease: 4, push: 7, thrust: 4, runway: 0, heli: true, calm: 0.78, high: 1.45, fixedGear: true, grass: true, deck: true, crates: 6, pax: 44, cargo: 11, pay: 4.7,
  },
  {
    id: 'mig29', name: 'MiG-29', nick: 'Fulcrum', maker: 'Mikoyan', year: 1983, cls: 'fighter', price: 285000, cockpit: 'fighter', engine: 'burner', engines: 2,
    about: 'Two engines far apart, wide shoulders and tough wheels made for rough runways. At airshows it is famous for standing on its tail.',
    facts: { 'Length': '17.3 m', 'Wingspan': '11.4 m', 'Real top speed': 'Mach 2.25', 'Crew': '1' },
    slow: 120, fast: 735, stall: 98, rotate: 126, approach: 142, turn: [1.5, 2.85, 0.52], ease: 8.5, push: 68, thrust: 12.4, runway: 600, grass: true, pax: 0, cargo: 1.3, pay: 1.55, arms: { bomb: 4 },
  },
  {
    id: 'f22', name: 'F-22 Raptor', nick: 'Raptor', maker: 'Lockheed Martin', year: 2005, cls: 'fighter', price: 320000, cockpit: 'fighter', engine: 'burner', engines: 2,
    about: 'Thrust vectoring, supercruise and a shape radar can hardly see. Nothing here turns harder.',
    facts: { 'Length': '18.9 m', 'Wingspan': '13.6 m', 'Real top speed': 'Mach 2.25', 'Crew': '1' },
    slow: 122, fast: 800, stall: 95, rotate: 128, approach: 145, turn: [1.6, 3.1, 0.55], ease: 9, push: 75, thrust: 13, runway: 650, deck: true, pax: 0, cargo: 1.5, pay: 1.6, arms: { bomb: 2 },
  },
  {
    id: 'b787', name: 'Boeing 787-9', nick: 'Dreamliner', maker: 'Boeing', year: 2014, cls: 'airliner', price: 340000, cockpit: 'airliner', engine: 'fan', engines: 2,
    about: 'Carbon-fibre wings that bend upwards in flight. Quiet, long-legged and very well paid.',
    facts: { 'Length': '62.8 m', 'Wingspan': '60.1 m', 'Real cruise': '488 kts', 'Seats': '296' },
    slow: 124, fast: 505, stall: 110, rotate: 135, approach: 142, turn: [0.42, 0.75, 0.17], ease: 2.7, push: 13, thrust: 4.9, runway: 1600, pax: 296, cargo: 50, pay: 6.4,
  },
  {
    id: 'v22', name: 'V-22 Osprey', nick: 'Osprey', maker: 'Bell Boeing', year: 2007, cls: 'tilt', price: 390000, cockpit: 'heli', engine: 'tilt', engines: 2,
    about: 'Half helicopter, half plane. It goes straight up, tilts its two giant rotors forward, and flies away twice as fast as any helicopter.',
    facts: { 'Length': '17.5 m', 'Rotors': '2 x 11.6 m', 'Real top speed': '275 kts', 'Seats': '24' },
    slow: 92, fast: 296, stall: 84, rotate: 92, approach: 104, turn: [0.8, 1.3, 0.34], ease: 4.6, push: 15, thrust: 5.6, runway: 300, vtol: true, tilt: true, calm: 0.85, high: 1.25, grass: true, deck: true, crates: 4, pax: 24, cargo: 9, pay: 5.8,
  },
  {
    id: 'beluga', name: 'Airbus Beluga XL', nick: 'Beluga', maker: 'Airbus', year: 2020, cls: 'heavy', price: 460000, cockpit: 'airliner', engine: 'fan', engines: 2,
    about: 'The hold on its back is so wide that two wings of another airliner fit inside. The pilots sit low, under its forehead.',
    facts: { 'Length': '63.1 m', 'Wingspan': '60.3 m', 'Real cruise': '398 kts', 'Cargo': '51 t' },
    slow: 120, fast: 446, stall: 105, rotate: 132, approach: 138, turn: [0.4, 0.66, 0.16], ease: 2.4, push: 11.5, thrust: 4.7, runway: 1500, big: true, pax: 0, cargo: 51, pay: 7.4,
  },
  {
    id: 'f35', name: 'F-35B Lightning II', nick: 'Lightning', maker: 'Lockheed Martin', year: 2015, cls: 'fighter', price: 520000, cockpit: 'fighter', engine: 'burner', engines: 1,
    about: 'A lid opens behind the pilot, the nozzle swings down, and a supersonic jet stands still in the air. It lands on a spot the size of a tennis court.',
    facts: { 'Length': '15.6 m', 'Wingspan': '10.7 m', 'Real top speed': 'Mach 1.6', 'Crew': '1' },
    slow: 120, fast: 660, stall: 98, rotate: 126, approach: 142, turn: [1.4, 2.8, 0.5], ease: 8.5, push: 60, thrust: 12, runway: 300, vtol: true, deck: true, pax: 0, cargo: 1.2, pay: 1.8, arms: { bomb: 2 },
  },
  {
    id: 'b747', name: 'Boeing 747-400', nick: 'Queen of the Skies', maker: 'Boeing', year: 1989, cls: 'heavy', price: 560000, cockpit: 'airliner', engine: 'fan', engines: 4,
    about: 'Four engines, two decks and a hump everybody knows. Needs a proper runway and a gentle hand.',
    facts: { 'Length': '70.7 m', 'Wingspan': '64.4 m', 'Real cruise': '492 kts', 'Seats': '416' },
    slow: 130, fast: 512, stall: 116, rotate: 142, approach: 150, turn: [0.37, 0.62, 0.15], ease: 2.3, push: 12, thrust: 4.5, runway: 1850, pax: 416, cargo: 110, pay: 8.6,
  },
  {
    id: 'a380', name: 'Airbus A380', nick: 'Superjumbo', maker: 'Airbus', year: 2007, cls: 'heavy', price: 690000, cockpit: 'airliner', engine: 'fan', engines: 4,
    about: 'Two full decks from nose to tail. No other airliner carries this many people, or this much luggage.',
    facts: { 'Length': '72.7 m', 'Wingspan': '79.8 m', 'Real cruise': '488 kts', 'Seats': '525' },
    slow: 126, fast: 500, stall: 111, rotate: 140, approach: 143, turn: [0.35, 0.58, 0.14], ease: 2.1, push: 11.5, thrust: 4.5, runway: 1850, pax: 525, cargo: 84, pay: 9.8,
  },
  {
    id: 'concorde', name: 'Concorde', nick: 'Concorde', maker: 'Aérospatiale / BAC', year: 1976, cls: 'supersonic', price: 780000, cockpit: 'airliner', engine: 'turbojet', engines: 4,
    about: 'Twice the speed of sound with a glass of water on the tray table. Lands fast with its nose in the air.',
    facts: { 'Length': '61.7 m', 'Wingspan': '25.6 m', 'Real top speed': 'Mach 2.04', 'Seats': '100' },
    slow: 165, fast: 1090, stall: 142, rotate: 172, approach: 175, turn: [0.55, 1.25, 0.2], ease: 3.4, push: 34, thrust: 6.8, runway: 1850, aoa: 1.8, pax: 100, cargo: 12, pay: 9.5,
  },
  {
    id: 'b52', name: 'Boeing B-52 Stratofortress', nick: 'Stratofortress', maker: 'Boeing', year: 1955, cls: 'bomber', price: 840000, cockpit: 'airliner', engine: 'fan', engines: 8,
    about: 'Eight engines and wings that never seem to end. It first flew in 1952 and is still at work today, older than everybody who flies it.',
    facts: { 'Length': '48.5 m', 'Wingspan': '56.4 m', 'Real top speed': '560 kts', 'Crew': '5' },
    slow: 128, fast: 530, stall: 110, rotate: 140, approach: 146, turn: [0.42, 0.74, 0.16], ease: 2.4, push: 13, thrust: 4.8, runway: 1850, pax: 0, cargo: 32, pay: 6.4, high: 1.4, arms: { bomb: 24, heavy: 4 },
  },
  {
    id: 'an225', name: 'Antonov An-225', nick: 'Mriya', maker: 'Antonov', year: 1988, cls: 'heavy', price: 950000, cockpit: 'airliner', engine: 'fan', engines: 6,
    about: 'Mriya means "dream". Six engines, 32 wheels and the heaviest plane that ever flew. Only one was ever finished.',
    facts: { 'Length': '84.0 m', 'Wingspan': '88.4 m', 'Real cruise': '430 kts', 'Cargo': '250 t' },
    slow: 128, fast: 462, stall: 112, rotate: 138, approach: 148, turn: [0.31, 0.5, 0.13], ease: 1.9, push: 10, thrust: 4.2, runway: 1850, pax: 0, cargo: 250, pay: 12,
  },
  {
    id: 'b2', name: 'Northrop B-2 Spirit', nick: 'Spirit', maker: 'Northrop', year: 1997, cls: 'bomber', price: 1150000, cockpit: 'airliner', engine: 'fan', engines: 4,
    about: 'One giant wing with no tail at all. Radar hardly sees it, and nothing else looks like it. Only 21 were ever built.',
    facts: { 'Length': '21.0 m', 'Wingspan': '52.4 m', 'Real top speed': '550 kts', 'Crew': '2' },
    slow: 126, fast: 545, stall: 104, rotate: 134, approach: 142, turn: [0.55, 1.05, 0.2], ease: 3.4, push: 17, thrust: 5.6, runway: 1700, pax: 0, cargo: 18, pay: 5.2, high: 1.75, arms: { bomb: 16, heavy: 2 },
  },
  {
    id: 'sr71', name: 'SR-71 Blackbird', nick: 'Blackbird', maker: 'Lockheed', year: 1966, cls: 'supersonic', price: 1400000, cockpit: 'fighter', engine: 'burner', engines: 2,
    about: 'Titanium, painted black, and faster than anything sent up to catch it. The far coast is 40 seconds away.',
    facts: { 'Length': '32.7 m', 'Wingspan': '16.9 m', 'Real top speed': 'Mach 3.3', 'Crew': '2' },
    slow: 175, fast: 1850, stall: 145, rotate: 180, approach: 185, turn: [0.6, 1.5, 0.2], ease: 4, push: 60, thrust: 9.5, runway: 1850, pax: 0, cargo: 2, pay: 3.2,
  },
];
// you can't buy these: they are only lent to you
export const LENT = [
  {
    id: 'buran', name: 'Buran', nick: 'Buran', maker: 'Molniya', year: 1988, cls: 'shuttle', price: 0, cockpit: 'airliner', engine: 'fan', engines: 0,
    about: 'A space shuttle. It flew to space once, landed all by itself, and rode around on the back of the Mriya.',
    facts: { 'Length': '36.4 m', 'Wingspan': '23.9 m', 'From space at': 'Mach 25', 'Engines for landing': 'none' },
    slow: 150, fast: 420, stall: 138, rotate: 180, approach: 178, turn: [0.62, 1.15, 0.22], ease: 3.6, push: 20, thrust: 0, runway: 2200, glide: 1.7, pax: 0, cargo: 30, pay: 1,
  },
];
export const byId = Object.fromEntries([...FLEET, ...LENT].map((p) => [p.id, p]));
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------- paint schemes ----------  slots: main, wing, belly, engine; camo: the second colour
// look: which painter in liveries.js draws the windows, stripes and markings
export const PAINTS = {
  airliner: [
    { id: 'halden', name: 'Halden Air', price: 0, main: '#e9edf0', wing: '#a9b1b8', belly: '#b9c0c6', engine: '#16263c', a: '#16263c', b: '#f26a2e', title: 'HALDEN', look: 'rise' },
    { id: 'aurora', name: 'Aurora', price: 9000, main: '#f1f3f2', wing: '#aab3b6', belly: '#0d5c63', engine: '#0d5c63', a: '#0d5c63', b: '#3fc9a5', title: 'AURORA', look: 'wave' },
    { id: 'heritage', name: 'Heritage 1970', price: 12000, main: '#eef0f0', wing: '#b6bcc1', belly: '#a9aeb3', engine: '#c9cdd1', a: '#8c1f28', b: '#d9902f', title: 'NORDIC', look: 'cheat', metal: 1 },
    { id: 'nightline', name: 'Nightline', price: 18000, main: '#1b1f25', wing: '#4a5058', belly: '#14171c', engine: '#1b1f25', a: '#c8a25a', b: '#8a6b34', title: 'NIGHTLINE', look: 'line' },
  ],
  an225: [
    { id: 'mriya', name: 'Mriya', price: 0, main: '#e8ebec', wing: '#aeb5ba', belly: '#b4bbc0', engine: '#d9dde0', a: '#1c5bb5', b: '#f4c31e', title: 'МРІЯ', look: 'mriya' },
    { id: 'haldenc', name: 'Halden Cargo', price: 15000, main: '#e9edf0', wing: '#a9b1b8', belly: '#16263c', engine: '#16263c', a: '#16263c', b: '#f26a2e', title: 'HALDEN CARGO', look: 'rise' },
    { id: 'nightc', name: 'Night Freight', price: 25000, main: '#1b1f25', wing: '#4a5058', belly: '#14171c', engine: '#1b1f25', a: '#c8a25a', b: '#8a6b34', title: 'NIGHT FREIGHT', look: 'line' },
  ],
  fighter: [
    { id: 'ghost', name: 'Ghost Grey', price: 0, main: '#7e868d', wing: '#7e868d', belly: '#959ca2', engine: '#7e868d', camo: '#646c74', scale: 0.16, a: '#4b5259', b: '#4b5259', title: 'HV', look: 'jet' },
    { id: 'splinter', name: 'Blue Splinter', price: 12000, main: '#7fa0b8', wing: '#7fa0b8', belly: '#a9bcc8', engine: '#7fa0b8', camo: '#35526b', scale: 0.2, hard: 1, a: '#1f3346', b: '#c33a2c', title: '07', look: 'jet' },
    { id: 'mesa', name: 'Mesa', price: 12000, main: '#b79a72', wing: '#b79a72', belly: '#a5a59c', engine: '#b79a72', camo: '#7c5a3c', scale: 0.16, a: '#4a3525', b: '#4a3525', title: '21', look: 'jet' },
    { id: 'ember', name: 'Ember Demo', price: 26000, main: '#16181b', wing: '#16181b', belly: '#16181b', engine: '#16181b', a: '#e4572a', b: '#f0a23a', title: 'EMBER', look: 'demo' },
  ],
  h145: [
    { id: 'rescue', name: 'Mountain Rescue', price: 0, main: '#e8b514', wing: '#e8b514', belly: '#c9241b', engine: '#e8b514', a: '#c9241b', b: '#f3f3ee', title: 'RESCUE', look: 'heli' },
    { id: 'coast', name: 'Coast Guard', price: 8000, main: '#eef0f0', wing: '#eef0f0', belly: '#1c3f6e', engine: '#eef0f0', a: '#d4481e', b: '#1c3f6e', title: 'COAST', look: 'heli' },
    { id: 'night', name: 'Night Flight', price: 15000, main: '#15181c', wing: '#15181c', belly: '#101214', engine: '#15181c', a: '#c8a25a', b: '#8a6b34', title: 'HALDEN', look: 'heli' },
  ],
  ch47: [
    { id: 'olive', name: 'Olive Drab', price: 0, main: '#434a38', wing: '#434a38', belly: '#434a38', engine: '#434a38', a: '#1d211a', b: '#8c8f7c', title: 'HV-47', look: 'tandem' },
    { id: 'relief', name: 'Island Relief', price: 14000, main: '#eceeee', wing: '#eceeee', belly: '#d9dcde', engine: '#eceeee', a: '#e0641e', b: '#1d3557', title: 'ISLAND RELIEF', look: 'tandem', band: 1 },
    { id: 'lift', name: 'Heavy Lift', price: 18000, main: '#b3231c', wing: '#b3231c', belly: '#8d1a15', engine: '#eceeee', a: '#eceeee', b: '#17191c', title: 'HEAVY LIFT', look: 'tandem', band: 1 },
    { id: 'night', name: 'Night Shift', price: 22000, main: '#17191d', wing: '#17191d', belly: '#121417', engine: '#17191d', a: '#c8a25a', b: '#8a6b34', title: 'HALDEN', look: 'tandem', band: 1 },
  ],
  dc3: [
    { id: 'silver', name: 'Silver Thirties', price: 0, main: '#c2c7cb', wing: '#c2c7cb', belly: '#b4b9bd', engine: '#c2c7cb', a: '#1c3f78', b: '#c8322a', title: 'HALDEN AIR LINES', look: 'dakota', metal: 1 },
    { id: 'coral', name: 'Coral Clipper', price: 9000, main: '#f0f1ec', wing: '#c9ced1', belly: '#c9ced1', engine: '#f0f1ec', a: '#0f7f86', b: '#f2915a', title: 'CORAL CLIPPER', look: 'dakota', top: 1 },
    { id: 'soldier', name: 'Old Soldier', price: 9000, main: '#4c5138', wing: '#4c5138', belly: '#8d979c', engine: '#4c5138', a: '#e9e7dc', b: '#17191c', title: 'K7', look: 'dakota', war: 1 },
    { id: 'arctic', name: 'Ice Mail', price: 12000, main: '#d8481f', wing: '#d8481f', belly: '#d8481f', engine: '#17191c', a: '#f2f3ef', b: '#17191c', title: 'ICE MAIL', look: 'dakota' },
  ],
  a10: [
    { id: 'hog', name: 'Hog Grey', price: 0, main: '#767e84', wing: '#767e84', belly: '#8d959a', engine: '#767e84', camo: '#5d656b', scale: 0.12, a: '#3a4046', b: '#3a4046', title: 'HV', look: 'hog' },
    { id: 'shark', name: 'Shark Mouth', price: 9000, main: '#767e84', wing: '#767e84', belly: '#8d959a', engine: '#767e84', camo: '#5d656b', scale: 0.12, a: '#23282d', b: '#b3261e', title: 'FT', look: 'hog', teeth: 1 },
    { id: 'lizard', name: 'Green Lizard', price: 12000, main: '#3f4a35', wing: '#3f4a35', belly: '#4a5142', engine: '#3f4a35', camo: '#262d2a', scale: 0.2, a: '#14181a', b: '#b3261e', title: 'EL', look: 'hog', teeth: 1 },
  ],
  ask21: [
    { id: 'club', name: 'Gliding Club', price: 0, main: '#f3f5f6', wing: '#f3f5f6', belly: '#c9241b', engine: '#f3f5f6', a: '#c9241b', b: '#1d3f73', title: 'HV-21', num: 'K', look: 'sail' },
    { id: 'dawn', name: 'Early Bird', price: 3000, main: '#f3f5f6', wing: '#f3f5f6', belly: '#f08a24', engine: '#f3f5f6', a: '#f08a24', b: '#f2c230', title: 'HV-DWN', num: '7', look: 'sail' },
    { id: 'alpine', name: 'Alpine Blue', price: 4500, main: '#f3f5f6', wing: '#f3f5f6', belly: '#1f6fb5', engine: '#f3f5f6', a: '#1f6fb5', b: '#62b9e8', title: 'HV-ALP', num: 'AL', look: 'sail' },
  ],
  beaver: [
    { id: 'north', name: 'North Star', price: 0, main: '#b5251c', wing: '#b5251c', belly: '#d5d9db', engine: '#b5251c', a: '#f0eee6', b: '#1b1f24', title: 'HV-BVR', look: 'bush' },
    { id: 'mail', name: 'Island Mail', price: 5000, main: '#f0ece0', wing: '#e6e2d6', belly: '#17456e', engine: '#f0ece0', a: '#17456e', b: '#f0a323', title: 'ISLAND MAIL', look: 'bush' },
    { id: 'moss', name: 'Moss', price: 5000, main: '#2f5140', wing: '#e8e3d2', belly: '#e8e3d2', engine: '#2f5140', a: '#e8e3d2', b: '#d98a2b', title: 'HV-MSS', look: 'bush' },
    { id: 'lagoon', name: 'Lagoon', price: 8000, main: '#12969c', wing: '#f3f1ea', belly: '#f3f1ea', engine: '#12969c', a: '#f3f1ea', b: '#f27d4a', title: 'CORAL HOPPER', look: 'bush' },
  ],
  stearman: [
    { id: 'cadet', name: 'Cadet', price: 0, main: '#1f4f8c', wing: '#f0b21e', belly: '#f0b21e', engine: '#1f4f8c', a: '#eef0ea', b: '#c0281e', title: '41', look: 'trainer' },
    { id: 'silver', name: 'Silver Wings', price: 4000, main: '#c3c8cb', wing: '#d9a51f', belly: '#c3c8cb', engine: '#c3c8cb', a: '#22272c', b: '#c0281e', title: '108', look: 'trainer' },
    { id: 'circus', name: 'Flying Circus', price: 6500, main: '#b3231b', wing: '#f1ede2', belly: '#f1ede2', engine: '#b3231b', a: '#f1ede2', b: '#17191c', title: 'WOW', look: 'trainer', circus: 1 },
  ],
  extra: [
    { id: 'blaze', name: 'Blaze', price: 0, main: '#f0f0ec', wing: '#c9241b', belly: '#c9241b', engine: '#c9241b', a: '#c9241b', b: '#16181b', title: 'HV-330', look: 'aero' },
    { id: 'wasp', name: 'Wasp', price: 5000, main: '#f0b81e', wing: '#f0b81e', belly: '#1b1d20', engine: '#1b1d20', a: '#1b1d20', b: '#f5f3ea', title: 'HV-BZZ', look: 'aero' },
    { id: 'lagoon', name: 'Lagoon', price: 8000, main: '#0f2f45', wing: '#17a0a8', belly: '#0f2f45', engine: '#0f2f45', a: '#17a0a8', b: '#f28a3c', title: 'HV-SEA', look: 'aero' },
  ],
  beluga: [
    { id: 'whale', name: 'Whale', price: 0, main: '#f0f3f5', wing: '#b3bcc2', belly: '#2a7fb8', engine: '#2a7fb8', a: '#2a7fb8', b: '#123a5c', title: 'HALDEN', look: 'whale' },
    { id: 'orca', name: 'Orca', price: 20000, main: '#17191d', wing: '#3a4047', belly: '#e8ecee', engine: '#17191d', a: '#eef1f2', b: '#eef1f2', title: 'HALDEN', look: 'whale', orca: 1 },
    { id: 'cargo', name: 'Halden Cargo', price: 15000, main: '#e9edf0', wing: '#a9b1b8', belly: '#16263c', engine: '#16263c', a: '#16263c', b: '#f26a2e', title: 'OVERSIZE', look: 'rise' },
  ],
  f18: [
    { id: 'deck', name: 'Deck Grey', price: 0, main: '#838b91', wing: '#838b91', belly: '#99a0a5', engine: '#838b91', camo: '#737b82', scale: 0.12, a: '#3f464d', b: '#3f464d', title: 'HV', look: 'navy', num: '207' },
    { id: 'valiant', name: 'Valiant Squadron', price: 14000, main: '#8b9298', wing: '#8b9298', belly: '#a2a8ad', engine: '#8b9298', a: '#16243a', b: '#e3a92b', title: 'HV', look: 'navy', num: '200', fins: 1 },
    { id: 'reef', name: 'Reef Aggressor', price: 18000, main: '#6f93a8', wing: '#6f93a8', belly: '#a9bcc8', engine: '#6f93a8', camo: '#2f4d63', scale: 0.17, hard: 1, a: '#17293a', b: '#c33a2c', title: '31', look: 'navy', num: '31' },
    { id: 'display', name: 'Navy Display', price: 32000, main: '#142a55', wing: '#142a55', belly: '#142a55', engine: '#142a55', a: '#eab42c', b: '#eab42c', title: '1', look: 'show', num: '1' },
  ],
  f14: [
    { id: 'gull', name: 'Gull Grey', price: 0, main: '#9aa1a5', wing: '#9aa1a5', belly: '#e2e4e2', engine: '#9aa1a5', a: '#1c2836', b: '#b3261e', title: 'HV', look: 'navy', num: '100', fins: 1 },
    { id: 'haze', name: 'Low Haze', price: 9000, main: '#7f888e', wing: '#7f888e', belly: '#949ca1', engine: '#7f888e', camo: '#6e777e', scale: 0.12, a: '#3c434a', b: '#3c434a', title: 'HV', look: 'navy', num: '112' },
    { id: 'sundown', name: 'Sundown', price: 18000, main: '#a3aaae', wing: '#a3aaae', belly: '#d9dcdb', engine: '#a3aaae', a: '#c5401f', b: '#f0b43a', title: 'HV', look: 'navy', num: '101', fins: 1 },
    { id: 'black', name: 'Black Cat', price: 32000, main: '#15171a', wing: '#15171a', belly: '#15171a', engine: '#15171a', a: '#d9b24a', b: '#d9b24a', title: 'HV', look: 'navy', num: '1' },
  ],
  v22: [
    { id: 'haze', name: 'Sea Haze', price: 0, main: '#767f86', wing: '#767f86', belly: '#8b949a', engine: '#767f86', a: '#2f363d', b: '#c9a13a', title: 'HVS VALIANT', look: 'osprey', ink: '#2f363d' },
    { id: 'relief', name: 'Island Relief', price: 15000, main: '#eceeee', wing: '#dfe2e3', belly: '#d9dcde', engine: '#eceeee', a: '#e0641e', b: '#1d3557', title: 'ISLAND RELIEF', look: 'osprey', band: 1, ink: '#1d3557' },
    { id: 'coast', name: 'Coast Guard', price: 15000, main: '#b3231c', wing: '#b3231c', belly: '#eceeee', engine: '#b3231c', a: '#eceeee', b: '#17191c', title: 'COAST GUARD', look: 'osprey', band: 1, ink: '#eceeee' },
    { id: 'forest', name: 'Forest', price: 18000, main: '#454d38', wing: '#454d38', belly: '#666b63', engine: '#454d38', camo: '#3a3126', scale: 0.09, a: '#1d211a', b: '#1d211a', title: 'HV-22', look: 'osprey', ink: '#1d211a' },
  ],
  p51: [
    { id: 'checker', name: 'Checker Nose', price: 0, main: '#b9bec3', wing: '#b9bec3', belly: '#b9bec3', engine: '#b9bec3', a: '#e2b01e', b: '#17191c', title: 'HV M', look: 'stang', metal: 1, check: 1 },
    { id: 'olive', name: 'Old Olive', price: 7000, main: '#4c5038', wing: '#4c5038', belly: '#9aa1a3', engine: '#4c5038', a: '#e9e7dc', b: '#a8281f', title: 'JV K', look: 'stang' },
    { id: 'racer', name: 'Red Rocket', price: 18000, main: '#a81f1b', wing: '#a81f1b', belly: '#a81f1b', engine: '#a81f1b', a: '#f2efe6', b: '#e2b01e', title: '15', look: 'stang', race: 1 },
  ],
  mig29: [
    { id: 'dove', name: 'Dove Grey', price: 0, main: '#8d979c', wing: '#8d979c', belly: '#a9b2b6', engine: '#8d979c', camo: '#667279', scale: 0.13, a: '#1f4e8c', b: '#e9eceb', title: '29', look: 'mig' },
    { id: 'steppe', name: 'Steppe Green', price: 12000, main: '#8c8a6a', wing: '#8c8a6a', belly: '#9fb0b6', engine: '#8c8a6a', camo: '#4c5a3e', scale: 0.15, a: '#b3261e', b: '#e9eceb', title: '07', look: 'mig' },
    { id: 'digital', name: 'Blue Digital', price: 18000, main: '#7f97a8', wing: '#7f97a8', belly: '#a9bcc8', engine: '#7f97a8', camo: '#3c5468', scale: 0.26, hard: 1, a: '#f0c53a', b: '#1c2b3a', title: '41', look: 'mig' },
    { id: 'display', name: 'Falcon Display', price: 30000, main: '#eceeee', wing: '#eceeee', belly: '#1d3f78', engine: '#eceeee', a: '#1d3f78', b: '#c62f25', title: '1', look: 'mig', wave: 1 },
  ],
  g650: [
    { id: 'pearl', name: 'Pearl', price: 0, main: '#f1f2f1', wing: '#c3c9cd', belly: '#e4e6e6', engine: '#f1f2f1', a: '#1c2a3c', b: '#b08d4c', title: '', look: 'biz' },
    { id: 'graphite', name: 'Graphite', price: 16000, main: '#23272c', wing: '#6a7076', belly: '#1b1e22', engine: '#23272c', a: '#c8a25a', b: '#8a6b34', title: '', look: 'biz' },
    { id: 'burgundy', name: 'Burgundy', price: 16000, main: '#eeeae3', wing: '#c5c3be', belly: '#5e1622', engine: '#5e1622', a: '#5e1622', b: '#c8a25a', title: '', look: 'biz', half: 1 },
    { id: 'ocean', name: 'Ocean Club', price: 20000, main: '#f1f3f2', wing: '#b6c0c4', belly: '#0e4c66', engine: '#0e4c66', a: '#0e4c66', b: '#36b3b8', title: '', look: 'biz', half: 1 },
  ],
  buran: [{ id: 'buran', name: 'Buran', price: 0, main: '#e4e6e5', wing: '#dcdfde', belly: '#24272a', engine: '#e4e6e5', a: '#1c1f22', b: '#b3261e', title: 'БУРАН', look: 'shuttle' }],
  spitfire: [
    { id: 'temperate', name: 'Temperate', price: 0, main: '#56603a', wing: '#56603a', belly: '#9fb0b0', engine: '#56603a', camo: '#5f4a35', scale: 0.32, hard: 1, a: '#d8dccf', b: '#9c2b22', title: 'HV A', look: 'warbird' },
    { id: 'coast', name: 'Coastal', price: 6000, main: '#5c6d78', wing: '#5c6d78', belly: '#a7b1b4', engine: '#5c6d78', camo: '#46545d', scale: 0.32, hard: 1, a: '#d8dccf', b: '#d9b23a', title: 'JV E', look: 'warbird' },
    { id: 'silver', name: 'Silver Racer', price: 16000, main: '#c3c8cc', wing: '#c3c8cc', belly: '#c3c8cc', engine: '#c3c8cc', a: '#a3221c', b: '#a3221c', title: '92', look: 'racer', metal: 1 },
  ],
  sr71: [
    { id: 'black', name: 'Blackbird', price: 0, main: '#1a1c20', wing: '#1a1c20', belly: '#1a1c20', engine: '#1a1c20', a: '#1a1c20', b: '#a02c25', title: '17976', look: 'sr' },
    { id: 'titanium', name: 'Bare Titanium', price: 60000, main: '#9b9a97', wing: '#9b9a97', belly: '#8d8c89', engine: '#85817b', a: '#1a1c20', b: '#a02c25', title: '972', look: 'sr', metal: 1 },
  ],
  b52: [
    { id: 'grey', name: 'Storm Grey', price: 0, main: '#4b5157', wing: '#4b5157', belly: '#454b51', engine: '#4b5157', a: '#1d2124', b: '#c9962f', title: 'RV', look: 'strato' },
    { id: 'jungle', name: 'Old Green', price: 32000, main: '#4f5a3a', wing: '#4f5a3a', belly: '#e4e6e2', engine: '#4f5a3a', camo: '#8a744f', scale: 0.045, hard: 1, a: '#e4e6e2', b: '#1d2124', title: 'RV', look: 'strato', white: 1 },
    { id: 'silver', name: 'Silver Fifties', price: 48000, main: '#b9bdc0', wing: '#b9bdc0', belly: '#e9ebea', engine: '#b9bdc0', a: '#1d2124', b: '#b3261e', title: '52', look: 'strato', white: 1, metal: 1 },
    { id: 'mother', name: 'Mothership', price: 60000, main: '#eceeee', wing: '#dfe2e3', belly: '#d5d9db', engine: '#eceeee', a: '#d8561c', b: '#17456e', title: '008', look: 'strato', fin: 1 },
  ],
  b2: [
    { id: 'spirit', name: 'Spirit Grey', price: 0, main: '#3b4046', wing: '#3b4046', belly: '#3b4046', engine: '#3b4046', a: '#22262b', b: '#5d646c', title: 'HV', look: 'none' },
    { id: 'night', name: 'Midnight', price: 30000, main: '#17191d', wing: '#17191d', belly: '#17191d', engine: '#17191d', a: '#22262b', b: '#c8a25a', title: 'HV', look: 'none' },
    { id: 'arctic', name: 'Arctic Test', price: 45000, main: '#c9d0d4', wing: '#c9d0d4', belly: '#a9b2b8', engine: '#c9d0d4', camo: '#8d9aa4', scale: 0.09, hard: 1, a: '#4b5259', b: '#6fd0ff', title: 'HV', look: 'none' },
  ],
  cl415: [
    { id: 'super', name: 'Fire Service', price: 0, main: '#f0b310', wing: '#f0b310', belly: '#e3a60c', engine: '#f0b310', a: '#c4201b', b: '#20262c', title: 'HALDEN FIRE', look: 'scoop' },
    { id: 'coast', name: 'Coast Rescue', price: 9000, main: '#eceeee', wing: '#eceeee', belly: '#d9dcde', engine: '#d4481e', a: '#d4481e', b: '#1d3557', title: 'COAST RESCUE', look: 'scoop' },
    { id: 'deep', name: 'Deep Blue', price: 14000, main: '#17456e', wing: '#17456e', belly: '#c9d0d4', engine: '#17456e', a: '#f0b310', b: '#eceeee', title: 'WATER BOMBER', look: 'scoop' },
  ],
  c130: [
    { id: 'grey', name: 'Transport Grey', price: 0, main: '#7d868d', wing: '#7d868d', belly: '#8b949a', engine: '#7d868d', a: '#2b3238', b: '#d9902f', title: 'HALDEN TRANSPORT', look: 'herc' },
    { id: 'relief', name: 'Island Relief', price: 12000, main: '#eceeee', wing: '#dfe2e3', belly: '#d9dcde', engine: '#eceeee', a: '#e0641e', b: '#1d3557', title: 'ISLAND RELIEF', look: 'herc', band: 1 },
    { id: 'forest', name: 'Forest', price: 12000, main: '#454d38', wing: '#454d38', belly: '#666b63', engine: '#454d38', camo: '#3a3126', scale: 0.05, a: '#1d211a', b: '#1d211a', title: 'HV-130', look: 'herc' },
    { id: 'polar', name: 'Polar Supply', price: 16000, main: '#e6e9ea', wing: '#c9402a', belly: '#c9ced1', engine: '#e6e9ea', a: '#c9402a', b: '#c9402a', title: 'POLAR SUPPLY', look: 'herc', tail: 1 },
  ],
  light: [
    { id: 'blue', name: 'Club Blue', price: 0, main: '#e9ecee', wing: '#e4e7e9', belly: '#d8dcdf', engine: '#e9ecee', a: '#1c4f8c', b: '#3c8fd0', title: 'HV-172', look: 'club' },
    { id: 'red', name: 'Flying School', price: 2500, main: '#eeeeea', wing: '#e6e6e2', belly: '#dcdcd8', engine: '#eeeeea', a: '#b3261e', b: '#e07a33', title: 'HV-SKY', look: 'club' },
    { id: 'bush', name: 'Bush Yellow', price: 5000, main: '#e0a526', wing: '#e0a526', belly: '#c98f1c', engine: '#e0a526', a: '#22262a', b: '#22262a', title: 'HV-BSH', look: 'club' },
  ],
};
export const paintsFor = (id) => PAINTS[id] || PAINTS[{ light: 'light', fighter: 'fighter' }[byId[id].cls] || 'airliner'];
