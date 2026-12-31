// Tips for the loading screen (and the short black pause before a flight).
const touch = matchMedia('(pointer: coarse)').matches;
const TIPS = [
  'If the game gets glitchy or slow, pick a lower Graphics number in Settings.',
  touch ? 'Tap the runway button while you fly and the game shows you the way down.' : 'Press F while you fly and the game shows you the way down to the nearest runway.',
  touch ? 'Landing: slide the throttle down early. Slow planes are easy to land.' : 'Landing: hold Ctrl early. Slow planes are easy to land.',
  'Fly at night and look over the bay by Seabright City. There are fireworks, and you can fly right past them.',
  'Fly through the blue frames and the runway will be right in front of you.',
  'Just before the wheels touch, lift the nose a little for a soft landing. Soft landings pay more.',
  'The Cessna is slow and friendly. It is the easiest plane to practise landings with.',
  'Landing challenges lend you the plane, so you can try the big ones before you buy them.',
  'Flying low and fast, rolling and looping all earn money. Do different tricks to earn more.',
  'There is a big red bridge over Raven Fjord. Flying under it pays well.',
  'Heavy planes need longer runways, but their contracts pay much more.',
  'The Antonov An-225 Mriya has six engines and 32 wheels. Only one was ever finished.',
  'Every airport and landmark you visit for the first time gives you a bonus.',
  'A glider has no engine. Look for eagles circling under a cloud: the air goes up there, so circle with them.',
  'Too high in the glider? Hold Ctrl and its air brakes come out of the wings.',
  'Wind that blows against a mountain has to go up, and so does a glider that flies along the slope.',
  'Want company? Choose Fly together, make a room and give your friends the code.',
  'Whoever makes the room can start a ring race for everybody. Choose the same plane for all and only flying counts.',
  'Flying too slowly makes the plane stall and drop. Nose down and more throttle fixes it.',
  'Pause and pick Photo mode: turn the camera around your plane, change the time of day and save the picture.',
  'After a landing or a crash you can watch the replay, with slow motion for the best part.',
  'Six families of whales live far out at sea. Fly low and look for the spray.',
  'The orange windsocks beside the runway show where the wind comes from.',
  'The helicopter stays where it is when you let go of everything. Use Shift and Ctrl to go up and down.',
  'The F-14 swings its wings back above 350 knots, and opens them again when you slow down.',
  'The V-22 Osprey takes off like a helicopter and flies like a plane. Press J to switch.',
  'The F-35B can stop in the air: slow down below 270 knots and press J.',
  'There are five helipads: on a hospital, an oil rig, a mountain hut, a lighthouse and a glacier.',
  'A rocket goes up from Red Mesa, in the south west, every few minutes. Its first stage comes back and lands on its legs.',
  'The Beaver stands on floats. Land on the sea wherever you like, or stop at a dock and get paid.',
  'A floatplane has no brakes on the water. Slow down early and let it drift up to the dock.',
  'Listen to the radio: sometimes people ask you for a favour, and it pays.',
  'New here? The career starts easy and teaches you everything. You even get planes for it.',
  'Finish the whole career and the Antonov An-225 Mriya is yours.',
  'Special flights: lead a lost plane home, refuel in the air, or find a life raft.',
  'Air refuelling: come up slowly and make tiny moves. Close to the basket the game helps you a little.',
  'Looking for a life raft? Red flares go up from it every few seconds.',
  'Lead a lost plane slowly. It cannot keep up with a fast one.',
  'The Beluga XL looks like a whale on purpose. The real one has a painted smile too.',
  'The Extra 330 is made for airshows. It rolls all the way round in under two seconds.',
  'The A-10 Warthog is slow, but nothing turns tighter between the hills.',
  'Every plane has its own cockpit. Press B, or pick it with the camera button.',
  'The Gulfstream flies film stars and princes. They pay very well, as long as you fly gently.',
  'Back from Space: the shuttle Buran has no engines for landing. Dive at the mark and lift the nose late.',
  'Follow the Leader: stay close behind and copy every turn. The smoke shows you the way.',
  'The Antonov An-225 was built to carry the space shuttle Buran on its back. Take its picture in Piggyback.',
  'The P-51 Mustang is the fastest propeller plane here. Try it at the Desert Pylons.',
  'The MiG-29 can use short and rough runways, thanks to its strong wheels.',
  'The F-16, F/A-18, F-22, MiG-29, A-10, B-2 and B-52 carry practice bombs. Look for the red and white targets on the map.',
  'Bombs land inside the ring you see on the ground. Fly level and drop when it turns blue.',
  'Hit several targets quickly after each other and each one pays more.',
  'Target practice lends you a B-2 Spirit, so you can try the flying wing for free.',
  'The yellow Canadair CL-415 is a flying boat. Touch the sea gently and it scoops up water.',
  'Forest fires: fly low over the flames and pour the water just before you reach them.',
  'The B-52 has eight engines and 24 bombs. Give it a lot of room to turn.',
  'Firefighting lends you the water bomber. You find it under Challenges.',
  'The Chinook can carry a lighthouse lamp, a cooling machine or a whole Cessna on a rope. Fly slowly near the end, or it keeps swinging.',
  'The DC-3 first flew in 1935. Hundreds of them still fly today.',
  'The C-130 Hercules drops crates on parachutes. The wind carries them a little, so trust the ring on the ground.',
  'Cargo drops lend you the Hercules. You find them under Challenges.',
  'Your Cessna can drop parcels too. Follow the orange smoke.',
  'Race again and you see your own best run as a see-through plane. Try to beat it.',
  'There is a new daily challenge every day. Each day in a row makes the prize bigger.',
  'Look in your logbook for badges. Every one of them pays prize money.',
  touch ? 'The smoke button makes a coloured trail behind your plane. Pick the colour in the hangar.' : 'Press N for airshow smoke. You pick the colour in the hangar.',
  '40 weather balloons are lost around the islands. Orange dots on the small map show the ones nearby.',
  'Airshows: do different tricks close to the crowd. The same trick again scores less.',
  'No engine? Keep the nose a little down. Speed is what keeps you flying.',
  'Click an airport on the map and the game guides you there.',
  'There is an aircraft carrier in the south. Planes with a hook can land on it, and a catapult throws you off again.',
  'On the carrier: do not lift the nose at the end. Fly straight into the cables.',
  'You pick the weather under Fly. Climb above the storm clouds and the sun is shining there.',
  'Lightning hits real airliners about once a year. It does them no harm, and yours neither.',
  'Contracts in rain, storms and fog pay more.',
  'Fog? Trust the blue frames. The runway shows up at the very end.',
  'There are 16 airports. Eagle Ridge and Gannet Rock have the shortest runways.',
  ...(touch ? [] : ['Space drops a practice bomb at the target ranges.', 'Press V to free the mouse, and V again to lock it.', 'Press C to change the camera. There is a cockpit, a wing seat and a fly-by view.', 'Press R to record a video of your flight.', 'Press H to hide the instruments for a nice screenshot.', 'Too close or too far away? Scroll to move the camera.']),
];
let left = [];
export function nextTip() {
  if (!left.length) left = TIPS.slice(1).sort(() => Math.random() - 0.5);
  return left.pop();
}
// keep showing new ones in this element; returns a function that stops it
export function rotateTips(el, every = 4200) {
  const timer = setInterval(() => {
    el.classList.remove('new');
    void el.offsetWidth;
    el.textContent = nextTip();
    el.classList.add('new');
  }, every);
  return () => clearInterval(timer);
}