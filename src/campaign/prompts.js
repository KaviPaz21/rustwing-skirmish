// What the screen tells the player to do at an objective. act: what the key does, shown within reach. how: the line under the current objective.
import { CAST } from './story.js';

// the words for one place, by mission and place, or for the same kind of place in every mission
const ACT = {
  doc: 'pick up the folder', db: 'use the database terminal', comms: 'listen to the recordings', sat: 'study the satellite pictures', wall: 'study the wall screen', table: 'use the map table', radio: 'tune the radio', 'm01.archive': 'read the old records', 'm01.comms': 'read the messages',
  package: 'take the package', post: 'copy the duty book', cave: 'read the hidden papers',
  lab: 'look over the laboratory', server: 'use the server terminal', file: 'take the file', office: 'look through the papers', 'm07.office': 'read the port orders', vault: 'open the vault', 'm03.extra': 'take the notebook', board: 'read the notice board',
  safe: 'open the safe', chart: 'study the command chart', gen: 'shut down this generator', 'm04.records': 'read the visitor book', plan: 'take the plan', 'm06.plan': 'open the safe',
  team: 'look through the staff files', rec: 'take the production record', ship: 'use the loading terminal', proto: 'photograph the prototype', line: 'stop this production line', 'm05.extra': 'read the inspector\u2019s report', mail: 'use the director\u2019s computer',
  intercept: 'tune in to the orders', countries: 'study the target map', allied: 'call the allies', dish: 'switch off this dish', 'm06.extra': 'read the recorded calls', code: 'read the note', names: 'read the list of names',
  harbour: 'use the harbour master\u2019s computer', beacon: 'use the emergency radio', bomb: 'disarm this charge', report: 'report on the ship\u2019s radio', logs: 'read the ship\u2019s log', notice: 'read the notice',
  'm08.records': 'look through the prisoner files', question: 'read the interview notes', lock: 'use the cell controls', evidence: 'pack her records', 'm08.extra': 'read the sample labels', letters: 'read the letters', files: 'take the prison files',
  officials: 'look through the files', link: 'read the folder', map: 'study the map', 'm09.extra': 'read the letters', admin: 'use the accounts computer',
  hall: 'photograph the machines', archive: 'use the archive terminal', 'm11.archive': 'check the archive seal', ev: 'take the sealed case', depend: 'study the control plan', ctl: 'start the safe shutdown here', 'm10.extra': 'read the menus', staff: 'look through the staff list', backup: 'use the terminal',
  box: 'take the box of records', truck: 'disable the truck', sys: 'switch off this system', hidden: 'read the hidden records', 'm12.records': 'use the records terminal', shred: 'stop this shredder', 'm12.extra': 'read the holiday list', old: 'look at the old photograph', command: 'use the terminal',
  operation: 'read the operation order', auth: 'open the duty officer\u2019s safe', abort: 'cancel the launch at this console', database: 'use the command terminal', 'm13.extra': 'tune in to the last messages', last: 'study the map', 'm15.last': 'take the last records',
  inf: 'photograph the machines', stop: 'shut the process down here', final: 'take the last records', lift: 'block the lift', 'm14.extra': 'read the drawings', where: 'tune in to the radio',
  cctv: 'use the camera controls', archivebox: 'take the archive', 'm15.extra': 'read the invoice', cell: 'open the cell',
};
const BY = { doc: 'read the papers', hack: 'use the terminal', tune: 'tune the receiver', sat: 'study the pictures', pick: 'look through the papers' };
const person = g => CAST[g.who]?.n || 'them', place = (g, k) => (Array.isArray(g.at) ? g.at : [g.at])[k] || '';

export const act = (g, k = 0) => { if (g.t === 'talk') return `talk to ${person(g)}`; if (g.t === 'arrest') return `arrest ${person(g)}`; const at = place(g, k), stem = at.replace(/\d+$/, ''), m = g.id?.slice(0, 3); return ACT[`${m}.${stem}`] || ACT[stem] || BY[g.panel] || g.text.replace(/^./, c => c.toLowerCase()); };
// a panel or a conversation starts on a press; work that takes time needs the key held down
export const press = g => g.panel || g.t === 'talk';
export const how = (g, key) => {
  const verb = press(g) ? 'press' : 'hold', many = g.pts?.length > 1;
  if (g.t === 'talk') return `Walk up to ${person(g)} and press ${key('use')} to talk`;
  if (g.t === 'arrest') return `Walk up to ${person(g)} and hold ${key('use')}. Do not shoot`;
  if (g.t === 'reach') return 'Follow the orange marker to the place';
  if (g.t === 'hold') return 'Go to the orange marker and stay there until the bar is full';
  if (g.t === 'bring') return `Lead ${g.who === 'both' ? 'both men' : person(g)} to the orange marker. Wait if they fall behind`;
  if (g.t === 'spot') return `Press ${key('bino')} for the binoculars and keep ${many ? 'each orange marker' : 'the orange marker'} in the middle`;
  return `Go to ${many ? 'each orange marker' : 'the orange marker'} and ${verb} ${key('use')} to ${act(g)}`;
};
