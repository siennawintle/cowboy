import { atom, read, update } from 'claude-code'
import type { ElementConstructor, Register, StateDollar, SvgProps, Timer } from 'claude-code'

import type { Show } from '../types'

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const PANE = 'cowboy'
const TITLE = 'Whip Cracker'
const FIRST_MOVE_AFTER_MS = 20_000 // Claude still working after this? Saddle up.
const NEXT_MOVE_EVERY_MS = 15_000 // ...and keep the show going while it works.
const CLOSE_AFTER_DONE_MS = 7_000 // how long the victory dance stays on the backdrop.

type Move = { id: string; name: string; lines: string[] }

const MOVES: Move[] = [
  {
    id: 'whip',
    name: 'Whip crack',
    lines: [
      'Git along, little tokens!',
      'Hyah! Them thoughts ain\u2019t gonna think themselves!',
      'Faster, partner! The saloon closes at sundown!',
    ],
  },
  {
    id: 'mega',
    name: 'Mega whip crack',
    lines: [
      'Stand back, folks. This one\u2019s got extra CRACK.',
      'KA-CRACK! That\u2019s the sound of motivation!',
      'I been practisin\u2019 this one since breakfast!',
    ],
  },
  {
    id: 'air',
    name: 'Air strike',
    lines: [
      'Callin\u2019 in air support on that there lag!',
      'Incoming! One anvil, express delivery!',
      'Ain\u2019t no hourglass safe in MY town.',
    ],
  },
  {
    id: 'duel',
    name: 'Duel with Claude',
    lines: [
      'Draw, partner! First one done wins!',
      'This town ain\u2019t big enough for two spinners!',
      'High noon, Claude. Show me them tokens.',
    ],
  },
  {
    id: 'lasso',
    name: 'Lasso the spinner',
    lines: [
      'Gonna rope me that loadin\u2019 spinner!',
      'Yee-haw! Come \u2019ere, you spinny varmint!',
      'Round and round she goes... GOTCHA!',
    ],
  },
]

const DONE_LINES = [
  'Yee-haw! Claude\u2019s done, partner!',
  'Much obliged, Claude. Fine work.',
  'Well I\u2019ll be! Answer\u2019s in!',
]
const ABORT_LINES = ['Whoa there! Reinin\u2019 it in.', 'Aw shucks, called off the ride.']
const IDLE_LINES = ['Quiet day in Tokenville.', 'Pick a move, partner!']

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)] as T
const moveById = (id: string) => MOVES.find(m => m.id === id) ?? (MOVES[0] as Move)

// ---------------------------------------------------------------------------
// State (survives reloads)
// ---------------------------------------------------------------------------

const show = atom(
  { plugin: 'cowboy-whip', key: 'show' } as const,
  { phase: 'idle', move: 'whip', line: IDLE_LINES[0], n: 0 } as Show,
  { shape: 'show-1' },
)
const pool = atom({ plugin: 'cowboy-whip', key: 'pool' } as const, MOVES.map(m => m.id), {
  shape: 'pool-1',
})

// ---------------------------------------------------------------------------
// The cartoon (SVG with SMIL animation)
// ---------------------------------------------------------------------------

const W = 340
const H = 240
const INK = '#2b2118'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function wrap(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > width && line) {
      out.push(line)
      line = word
    } else line = (line + ' ' + word).trim()
  }
  if (line) out.push(line)
  return out
}

function star(cx: number, cy: number, r: number, spikes = 9): string {
  const pts: string[] = []
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45
    const a = (Math.PI * i) / spikes - Math.PI / 2
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`)
  }
  return pts.join(' ')
}

// A burst that pops in at `at` (0..1 of `dur`) and fades.
function burst(cx: number, cy: number, r: number, word: string, dur: number, at: number, size = 14): string {
  const a = Math.max(0.001, at - 0.02)
  const b = Math.min(0.998, at + 0.18)
  const kt = `0;${a.toFixed(3)};${at.toFixed(3)};${b.toFixed(3)};1`
  const op = `<animate attributeName="opacity" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="0;0;1;1;0"/>`
  const sc = `<animateTransform attributeName="transform" type="scale" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="0.2;0.2;1.25;1;0.8"/>`
  const sparks = [0, 1, 2, 3, 4, 5]
    .map(i => {
      const ang = (i * Math.PI) / 3 + 0.3
      const x1 = Math.cos(ang) * r * 1.1
      const y1 = Math.sin(ang) * r * 1.1
      const x2 = Math.cos(ang) * r * 1.6
      const y2 = Math.sin(ang) * r * 1.6
      const c = ['#ff3b30', '#ffb000', '#00a2ff'][i % 3]
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`
    })
    .join('')
  return `<g transform="translate(${cx},${cy})"><g opacity="0">${op}${sc}
    <polygon points="${star(0, 0, r)}" fill="#ffd23f" stroke="#ff7a00" stroke-width="2.5" stroke-linejoin="round"/>
    ${sparks}
    <text x="0" y="${size / 3}" text-anchor="middle" font-family="Comic Sans MS, Chalkboard SE, Marker Felt, sans-serif" font-weight="900" font-size="${size}" fill="#d62828" stroke="#fff" stroke-width="0.6">${esc(word)}</text>
  </g></g>`
}

function bubble(text: string, x = 112, y = 8, w = 220): string {
  const lines = wrap(text, 30)
  const h = lines.length * 15 + 14
  const tspans = lines
    .map((l, i) => `<tspan x="${x + w / 2}" dy="${i === 0 ? 0 : 15}">${esc(l)}</tspan>`)
    .join('')
  return `<g>
    <animateTransform attributeName="transform" type="translate" dur="0.35s" values="0,-6;0,1;0,0" fill="freeze"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
    <path d="M${x + 18},${y + h - 1} L${x - 22},${y + h + 26} L${x + 38},${y + h - 1}" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="${x + 16}" y="${y + h - 4}" width="24" height="5" fill="#fff"/>
    <text x="${x + w / 2}" y="${y + 21}" text-anchor="middle" font-family="Comic Sans MS, Chalkboard SE, Marker Felt, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">${tspans}</text>
  </g>`
}

// The cowboy: x is his spine. `arm` is the right arm + prop, drawn by each move.
function cowboy(arm: string, opts: { hatAnim?: string; bodyAnim?: string } = {}): string {
  const s = `stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"`
  return `<g>${opts.bodyAnim ?? ''}
    <circle cx="70" cy="98" r="12" fill="#ffe0bd" stroke="${INK}" stroke-width="3"/>
    <circle cx="74" cy="96" r="1.6" fill="${INK}"/>
    <path d="M71,103 Q75,106 79,102" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M62,92 Q70,88 82,92" stroke="#7a4a1e" stroke-width="2" fill="none"/>
    <g>${opts.hatAnim ?? ''}
      <ellipse cx="70" cy="87" rx="20" ry="4" fill="#a0632b" stroke="${INK}" stroke-width="2.5"/>
      <path d="M59,87 L61,70 Q70,64 79,70 L81,87 Z" fill="#a0632b" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="60" y="80" width="20" height="4" fill="#d62828"/>
    </g>
    <path d="M64,111 L76,111 L70,118 Z" fill="#d62828" stroke="${INK}" stroke-width="1.5"/>
    <line x1="70" y1="110" x2="70" y2="150" ${s}/>
    <path d="M70,120 L56,134 L62,146" ${s}/>
    <path d="M70,150 L58,186 M70,150 L84,186" ${s}/>
    <path d="M52,187 L60,187 M82,187 L92,187" stroke="#7a4a1e" stroke-width="6" stroke-linecap="round"/>
    ${arm}
  </g>`
}

const ground = `<path d="M0,190 L${W},190" stroke="#c48a4a" stroke-width="3"/>
  <circle cx="300" cy="150" r="2" fill="#c48a4a"/><circle cx="160" cy="205" r="2" fill="#c48a4a"/>
  <path d="M292,190 v-26 m0,10 h-8 v-8 m8,14 h8 v-12" stroke="#3f8f4f" stroke-width="5" stroke-linecap="round" fill="none"/>`

let bareFrame = false // true while drawing for the backdrop: no card, no <svg>

function frame(inner: string, n: number, bg = '#fdf1d8'): string {
  if (bareFrame) return `<g>${ground}${inner}</g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><!-- take ${n} -->
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="${bg}" stroke="#c48a4a" stroke-width="2"/>
  <circle cx="300" cy="30" r="0"/>
  ${ground}${inner}</svg>`
}

const whipArm = (dur: number, kt: string, handVals: string, whipVals: string, width = 3) => `
  <path stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none">
    <animate attributeName="d" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="${handVals}"/>
  </path>
  <path stroke="#6b3e17" stroke-width="${width}" stroke-linecap="round" fill="none">
    <animate attributeName="d" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="${whipVals}"/>
  </path>`

function drawMove(move: string, line: string, n: number): string {
  switch (move) {
    case 'mega': {
      const d = 2.4
      const kt = '0;0.2;0.35;0.45;0.55;0.65;0.75;1'
      const arm = whipArm(
        d,
        kt,
        [
          'M70,120 L60,92',
          'M70,120 L86,90',
          'M70,120 L96,108',
          'M70,120 L60,92',
          'M70,120 L96,108',
          'M70,120 L60,92',
          'M70,120 L98,112',
          'M70,120 L60,92',
        ].join(';'),
        [
          'M60,92 Q30,40 10,90',
          'M86,90 Q60,10 140,30',
          'M96,108 Q170,40 250,70',
          'M60,92 Q30,40 10,90',
          'M96,108 Q170,140 270,120',
          'M60,92 Q30,40 10,90',
          'M98,112 Q190,40 300,60',
          'M60,92 Q30,40 10,90',
        ].join(';'),
        4.5,
      )
      const shake = `<animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.74;0.76;0.78;0.8;0.82;1" values="0,0;0,0;-4,2;4,-2;-3,1;0,0;0,0"/>`
      const hat = `<animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.75;0.85;0.95;1" values="0,0;0,0;0,-28;0,0;0,0"/>`
      return frame(
        `<g>${shake}${cowboy(arm, { hatAnim: hat })}
          ${burst(250, 70, 18, 'CRACK!', d, 0.35, 11)}
          ${burst(270, 122, 18, 'CRACK!', d, 0.55, 11)}
          ${burst(285, 75, 34, 'KA-BLAM!', d, 0.75, 15)}</g>
          ${bubble(line)}`,
        n,
      )
    }
    case 'air': {
      const d = 4
      const plane = `<g>
        <animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" values="-90,72;420,62"/>
        <path d="M0,0 L44,0 Q52,4 44,9 L0,9 Z" fill="#d62828" stroke="${INK}" stroke-width="2"/>
        <rect x="14" y="-8" width="18" height="4" fill="#ffb000" stroke="${INK}" stroke-width="1.5"/>
        <rect x="14" y="12" width="18" height="4" fill="#ffb000" stroke="${INK}" stroke-width="1.5"/>
        <path d="M0,0 L-8,-8 L-4,4 Z" fill="#d62828" stroke="${INK}" stroke-width="1.5"/>
        <line x1="52" y1="-6" x2="52" y2="14" stroke="${INK}" stroke-width="2">
          <animate attributeName="y1" dur="0.15s" repeatCount="indefinite" values="-6;4;-6"/>
          <animate attributeName="y2" dur="0.15s" repeatCount="indefinite" values="14;4;14"/>
        </line>
        <circle cx="30" cy="-1" r="4" fill="#ffe0bd" stroke="${INK}" stroke-width="1.5"/>
      </g>`
      const anvil = `<g opacity="0">
        <animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.34;0.35;0.8;0.85;1" values="0;0;1;1;0;0"/>
        <animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.35;0.52;0.56;1" values="0,0;0,0;0,98;0,98;0,98" calcMode="linear"/>
        <path d="M188,72 L222,72 L226,78 L214,80 L214,88 L222,92 L188,92 L196,88 L196,80 L184,78 Z" fill="#555" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <text x="205" y="70" text-anchor="middle" font-family="sans-serif" font-size="8" font-weight="900" fill="#d62828">HURRY</text>
      </g>`
      const hourglass = `<g transform="translate(205,190)"><g>
        <animateTransform attributeName="transform" type="scale" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.52;0.55;0.8;0.9;1" values="1,1;1,1;1.5,0.25;1.5,0.25;1,1;1,1"/>
        <path d="M-12,-34 L12,-34 L0,-17 L12,0 L-12,0 L0,-17 Z" fill="#ffe9a8" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
        <text x="0" y="-38" text-anchor="middle" font-family="sans-serif" font-size="8" font-weight="900" fill="${INK}">LAG</text>
      </g></g>`
      const arm = `<path d="M70,120 L82,100 L80,88" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none">
          <animate attributeName="d" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.3;0.6;1" values="M70,120 L86,108 L96,102;M70,120 L82,100 L80,88;M70,120 L82,100 L80,88;M70,120 L86,108 L96,102"/>
        </path>`
      return frame(
        `${cowboy(arm)}${plane}${anvil}${hourglass}
         ${burst(205, 168, 24, 'BONK!', d, 0.55, 13)}
         ${bubble(line)}`,
        n,
      )
    }
    case 'duel': {
      const d = 3.2
      const arm = `<path stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none">
          <animate attributeName="d" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.25;0.3;1" values="M70,120 L80,140;M70,120 L80,140;M70,120 L100,118;M70,120 L100,118"/>
        </path>
        <g><animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.25;0.3;1" values="0,22;0,22;0,0;0,0"/>
          <rect x="98" y="112" width="18" height="7" rx="2" fill="#888" stroke="${INK}" stroke-width="2"/>
          <g opacity="0"><animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.38;0.4;0.75;0.77;1" values="0;0;1;1;0;0"/>
            <line x1="116" y1="115" x2="150" y2="115" stroke="${INK}" stroke-width="1.5"/>
            <rect x="150" y="104" width="40" height="20" fill="#fff" stroke="${INK}" stroke-width="2"/>
            <text x="170" y="118" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="11" fill="#d62828">BANG!</text>
          </g>
        </g>`
      const claude = `<g>
        <animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.38;0.48;0.58;1" values="0,0;0,0;0,-40;0,0;0,0"/>
        <circle cx="265" cy="160" r="26" fill="#e9825b" stroke="${INK}" stroke-width="3"/>
        <ellipse cx="256" cy="155" rx="3" ry="4" fill="${INK}"/><ellipse cx="274" cy="155" rx="3" ry="4" fill="${INK}"/>
        <path d="M257,170 Q265,175 273,170" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M246,184 L242,190 M284,184 L288,190" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M240,158 L230,146 M290,158 L300,146" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
        <text x="265" y="131" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="${INK}">Claude</text>
        <g><circle cx="300" cy="120" r="3" fill="${INK}"><animate attributeName="opacity" dur="1s" repeatCount="indefinite" values="1;0.2;1"/></circle>
          <circle cx="310" cy="112" r="3" fill="${INK}"><animate attributeName="opacity" dur="1s" begin="0.33s" repeatCount="indefinite" values="1;0.2;1"/></circle>
          <circle cx="320" cy="104" r="3" fill="${INK}"><animate attributeName="opacity" dur="1s" begin="0.66s" repeatCount="indefinite" values="1;0.2;1"/></circle></g>
        <g opacity="0"><animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.45;0.47;0.85;0.87;1" values="0;0;1;1;0;0"/>
          <rect x="214" y="84" width="104" height="22" rx="10" fill="#fff" stroke="${INK}" stroke-width="2"/>
          <text x="266" y="99" text-anchor="middle" font-family="Comic Sans MS, Chalkboard SE, sans-serif" font-size="10.5" font-weight="700" fill="${INK}">Missed! Still thinkin\u2019!</text>
        </g>
      </g>`
      const tumbleweed = `<g><animateTransform attributeName="transform" type="translate" dur="5s" repeatCount="indefinite" values="-30,0;380,0"/>
        <g><animateTransform attributeName="transform" type="rotate" dur="1s" repeatCount="indefinite" values="0 0 178;360 0 178"/>
          <circle cx="0" cy="178" r="11" fill="none" stroke="#b5894b" stroke-width="2" stroke-dasharray="5 3"/>
          <path d="M-8,172 Q0,186 8,172 M-9,182 Q0,168 9,182" stroke="#b5894b" stroke-width="1.5" fill="none"/>
        </g></g>`
      return frame(`${tumbleweed}${cowboy(arm)}${claude}${bubble(line, 112, 8, 200)}`, n, '#ffe3b3')
    }
    case 'lasso': {
      const d = 3
      const arm = `<path d="M70,120 L80,96 L78,78" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <g><animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.55;0.56;0.95;0.96;1" values="1;1;0;0;1;1"/>
          <line x1="78" y1="78" x2="78" y2="66" stroke="#a0632b" stroke-width="2.5"/>
          <ellipse cx="78" cy="62" rx="26" ry="6" fill="none" stroke="#a0632b" stroke-width="3">
            <animate attributeName="rx" dur="0.5s" repeatCount="indefinite" values="26;6;26"/>
          </ellipse></g>
        <g opacity="0"><animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.55;0.56;0.95;0.96;1" values="0;0;1;1;0;0"/>
          <path d="M78,78 Q160,40 240,150" stroke="#a0632b" stroke-width="2.5" fill="none" stroke-dasharray="260" stroke-dashoffset="260">
            <animate attributeName="stroke-dashoffset" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.56;0.7;1" values="260;260;0;0"/>
          </path>
          <ellipse cx="255" cy="152" rx="26" ry="9" fill="none" stroke="#a0632b" stroke-width="3">
            <animate attributeName="rx" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.68;0.75;1" values="40;40;20;20"/>
          </ellipse></g>`
      const spinner = `<g><animateTransform attributeName="transform" type="translate" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.75;0.9;1" values="0,0;0,0;-30,0;-30,0"/>
        <g><animateTransform attributeName="transform" type="rotate" dur="0.8s" repeatCount="indefinite" values="0 255 152;360 255 152"/>
          <circle cx="255" cy="152" r="18" fill="none" stroke="#bbb" stroke-width="6"/>
          <path d="M255,134 A18,18 0 0 1 273,152" fill="none" stroke="#00a2ff" stroke-width="6" stroke-linecap="round"/>
        </g>
        <text x="255" y="185" text-anchor="middle" font-family="sans-serif" font-size="9" font-weight="700" fill="${INK}">loading\u2026</text></g>`
      return frame(`${cowboy(arm)}${spinner}${burst(250, 120, 18, 'YOINK!', d, 0.76, 11)}${bubble(line)}`, n)
    }
    case 'done': {
      const hat = `<animateTransform attributeName="transform" type="translate" dur="1.6s" repeatCount="indefinite" keyTimes="0;0.3;0.6;1" values="0,0;8,-14;0,0;0,0"/>`
      const jump = `<animateTransform attributeName="transform" type="translate" dur="0.8s" repeatCount="3" values="0,0;0,-14;0,0"/>`
      const arm = `<path d="M70,120 L88,104 L80,88" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`
      const confetti = [0, 1, 2, 3, 4, 5, 6, 7]
        .map(i => {
          const x = 130 + i * 24
          const c = ['#ff3b30', '#ffb000', '#00a2ff', '#3f8f4f'][i % 4]
          return `<rect x="${x}" y="70" width="6" height="10" fill="${c}"><animate attributeName="y" dur="${1.4 + (i % 3) * 0.3}s" repeatCount="indefinite" values="66;190"/><animateTransform attributeName="transform" type="rotate" dur="0.7s" repeatCount="indefinite" values="0 ${x + 3} 120;360 ${x + 3} 120"/></rect>`
        })
        .join('')
      return frame(`${confetti}${cowboy(arm, { hatAnim: hat, bodyAnim: jump })}${bubble(line)}`, n, '#e9f7dc')
    }
    case 'idle': {
      const arm = `<path d="M70,120 L84,134 L78,146" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <path d="M78,146 q10,4 14,-6 q6,-12 -6,-10 q-14,2 -8,16" stroke="#6b3e17" stroke-width="2.5" fill="none"/>`
      const zzz = `<text x="96" y="78" font-family="sans-serif" font-size="12" font-weight="700" fill="${INK}">z<animate attributeName="opacity" dur="2s" repeatCount="indefinite" values="0;1;0"/></text>`
      return frame(`${cowboy(arm)}${zzz}${bubble(line)}`, n)
    }
    default: {
      const d = 1.4
      const kt = '0;0.4;0.55;0.7;1'
      const arm = whipArm(
        d,
        kt,
        'M70,120 L84,104;M70,120 L62,92;M70,120 L96,110;M70,120 L96,112;M70,120 L84,104',
        'M84,104 Q70,150 110,180;M62,92 Q30,40 10,90;M96,110 Q160,50 230,100;M96,112 Q170,110 240,88;M84,104 Q70,150 110,180',
      )
      return frame(`${cowboy(arm)}${burst(240, 92, 22, 'CRACK!', d, 0.6, 12)}${bubble(line)}`, n)
    }
  }
}

// ---------------------------------------------------------------------------
// The backdrop: the whole window behind the chat, like a stage set
// ---------------------------------------------------------------------------

const BW = 1200
const BH = 800

// Deterministic wobble so the cracks don't change on every redraw.
const wob = (i: number) => (Math.sin(i * 12.9898) * 43758.5453) % 1

function cracks(cx: number, cy: number): string {
  const out: string[] = []
  for (let k = 0; k < 16; k++) {
    const ang = (k / 16) * Math.PI * 2 + wob(k) * 0.3
    let x = cx
    let y = cy
    const pts = [`${x},${y}`]
    const len = 260 + Math.abs(wob(k + 7)) * 520
    for (let step = 1; step <= 6; step++) {
      const r = (len / 6) * step
      const jit = wob(k * 10 + step) * 0.35
      x = cx + Math.cos(ang + jit) * r
      y = cy + Math.sin(ang + jit) * r * 0.8
      pts.push(`${x.toFixed(0)},${y.toFixed(0)}`)
    }
    out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${INK}" stroke-width="2" stroke-linejoin="round" opacity="0.75"/>`)
  }
  return out.join('')
}

function bomber(y: number, dur: number, delay: number, scale: number): string {
  return `<g><animateTransform attributeName="transform" type="translate" dur="${dur}s" begin="${delay}s" repeatCount="indefinite" values="${BW + 150},${y};-400,${y - 30}"/>
    <g transform="scale(${scale})">
      <path d="M0,0 Q-6,6 0,12 L70,14 L84,8 L70,0 Z" fill="#6f7d3c" stroke="${INK}" stroke-width="1.5"/>
      <path d="M30,6 L18,-22 L30,-22 L48,6 Z M30,8 L18,36 L30,36 L48,8 Z" fill="#5d6a31" stroke="${INK}" stroke-width="1.5"/>
      <path d="M70,2 L80,-12 L86,-12 L82,6 Z" fill="#5d6a31" stroke="${INK}" stroke-width="1.5"/>
      <circle cx="30" cy="-12" r="5" fill="#fff" stroke="#1d3d8f" stroke-width="2"/>
      <ellipse cx="6" cy="5" rx="5" ry="3" fill="#bfe3ff" stroke="${INK}" stroke-width="1"/>
    </g></g>`
}

function boom(cx: number, cy: number, r: number, dur: number, at: number): string {
  const kt = `0;${(at - 0.01).toFixed(3)};${at.toFixed(3)};${(at + 0.12).toFixed(3)};${Math.min(0.99, at + 0.3).toFixed(3)};1`
  return `<g transform="translate(${cx},${cy})"><circle r="0" fill="url(#boom)">
    <animate attributeName="r" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="0;0;${r * 0.3};${r};${r * 1.2};0"/>
    <animate attributeName="opacity" dur="${dur}s" repeatCount="indefinite" keyTimes="${kt}" values="0;0;1;0.95;0;0"/>
  </circle></g>`
}

function bigFx(move: string): string {
  switch (move) {
    case 'mega': {
      const d = 2.4
      const op = `<animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;0.74;0.76;0.97;1" values="0;0;1;1;0"/>`
      return `<g opacity="0">${op}${cracks(760, 560)}
        <text x="760" y="470" text-anchor="middle" font-family="Comic Sans MS, Chalkboard SE, Marker Felt, sans-serif" font-weight="900" font-size="44" fill="#d62828" stroke="#fff" stroke-width="1.5">MEGA-ULTRA-GIGA CRACK!!!</text></g>`
    }
    case 'air': {
      const d = 4
      const bombs = [380, 520, 660, 800, 940, 1080]
        .map((x, i) => {
          const t0 = 0.28 + i * 0.03
          return `<ellipse cx="${x}" cy="200" rx="5" ry="11" fill="#333" opacity="0">
            <animate attributeName="opacity" dur="${d}s" repeatCount="indefinite" keyTimes="0;${t0.toFixed(2)};${(t0 + 0.01).toFixed(2)};${(t0 + 0.22).toFixed(2)};${(t0 + 0.23).toFixed(2)};1" values="0;0;1;1;0;0"/>
            <animate attributeName="cy" dur="${d}s" repeatCount="indefinite" keyTimes="0;${t0.toFixed(2)};${(t0 + 0.22).toFixed(2)};1" values="200;200;${560 + (i % 3) * 60};${560 + (i % 3) * 60}"/>
          </ellipse>`
        })
        .join('')
      const booms = [380, 520, 660, 800, 940, 1080]
        .map((x, i) => boom(x, 570 + (i % 3) * 60, 70 + (i % 2) * 30, d, 0.51 + i * 0.03))
        .join('')
      return `${bomber(150, d, 0, 3)}${bomber(280, d, -0.6, 2.4)}${bombs}${booms}`
    }
    case 'duel':
      return `<circle cx="1080" cy="130" r="60" fill="#ffd23f" opacity="0.9"/>
        <text x="1080" y="230" text-anchor="middle" font-family="Comic Sans MS, Chalkboard SE, sans-serif" font-weight="900" font-size="26" fill="#a0632b">HIGH NOON</text>`
    case 'done':
      return Array.from({ length: 28 }, (_, i) => {
        const x = 40 + i * 42
        const c = ['#ff3b30', '#ffb000', '#00a2ff', '#3f8f4f'][i % 4]
        return `<rect x="${x}" y="-20" width="10" height="16" fill="${c}"><animate attributeName="y" dur="${(2 + (i % 5) * 0.4).toFixed(1)}s" begin="${((i % 7) * 0.25).toFixed(2)}s" repeatCount="indefinite" values="-20;${BH + 20}"/></rect>`
      }).join('')
    default:
      return ''
  }
}

function backdropSvg(move: string, line: string, n: number): string {
  bareFrame = true
  const stage = drawMove(move, line, n)
  bareFrame = false
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BW} ${BH}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><!-- take ${n} -->
  <defs><radialGradient id="boom"><stop offset="0" stop-color="#fff3a0"/><stop offset="0.35" stop-color="#ffb000"/><stop offset="0.7" stop-color="#ff3b30"/><stop offset="1" stop-color="#ff3b30" stop-opacity="0"/></radialGradient></defs>
  ${bigFx(move)}
  <g transform="translate(40,370) scale(1.7)">${stage}</g></svg>`
}

// Terminal (no SVG): a little ASCII number per move.
const ASCII: Record<string, string[]> = {
  whip: ['   _[]_          ', '   (o_o)   ~~~~*CRACK!*', '   /|\\~~~~~      ', '   / \\           '],
  mega: ['   _[]_    \\|/   ', '   (O_O)~~~~*KA-BLAM!*', '   /|\\    /|\\   ', '   / \\           '],
  air: ['  =\u2708=   [ANVIL]   ', '   _[]_     |      ', '   (^_^)/   v BONK!', '   / \\   [LAG]   '],
  duel: ['   _[]_         (o.o) ...', '   (-_-)=\u2501 BANG!  /|\\ ', '   /|        "missed!"', '   / \\    ~tumbleweed~'],
  lasso: ['   _[]_  O\u00b0\u00b0\u00b0\u00b0\u00b0\u00b0\u00b0\u00b0', '   (>_<)/       (\u25cc)', '   /|      YOINK!', '   / \\  '],
  done: ['  \\_[]_/  YEE-HAW!', '   (^o^)/ ', '   /|     ', '   / \\    '],
  idle: ['   _[]_   z z', '   (-_-)  ', '   /|\\    ', '   / \\    '],
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

async function perform($: StateDollar, moveId: string, phase: Show['phase']) {
  const move = moveById(moveId)
  await update($, show, (s): Show => ({ phase, move: move.id, line: pick(move.lines), n: s.n + 1 }))
}

async function randomMove($: StateDollar) {
  const ids = await read($, pool)
  return pick(ids.length ? ids : MOVES.map(m => m.id))
}

export const register: Register = on => {
  // Module variables reset on reload; that's fine for timers.
  let firstTimer: Timer | undefined
  let againTimer: Timer | undefined
  let closeTimer: Timer | undefined
  let mainTurn: string | undefined

  const stopTimers = () => {
    firstTimer?.cancel()
    againTimer?.cancel()
    firstTimer = againTimer = undefined
  }

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'cowboy', description: 'Open the Whip Cracker cowboy and his menu of moves' })
    // The cowboy performs on the window's backdrop, behind the chat text.
    await $.theme.set({ backdrop: { scene: 'cowboy', glass: { blur: 0, opacity: 0.35 } } })
    const saved = (await $.store.get('pool')) as string[] | undefined
    if (Array.isArray(saved)) await update($, pool, () => saved.filter(id => MOVES.some(m => m.id === id)))
    return next(e)
  })

  on('command.run', { command: 'cowboy' }, async $ => {
    closeTimer?.cancel()
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Howdy! The cowboy\u2019s pane is open. Pick a move, or let him loose when Claude dawdles.' }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId) return next(e) // subagents don't get the whip
    mainTurn = e.turnId
    stopTimers()
    closeTimer?.cancel()
    firstTimer = $.clock.after(FIRST_MOVE_AFTER_MS, async () => {
      if (mainTurn !== e.turnId) return
      await perform($, await randomMove($), 'working')
      againTimer = $.clock.every(NEXT_MOVE_EVERY_MS, async () => {
        if (mainTurn !== e.turnId) return
        await perform($, await randomMove($), 'working')
      })
    })
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId || e.turnId !== mainTurn) return next(e)
    const wasPerforming = !!againTimer
    stopTimers()
    mainTurn = undefined
    if (wasPerforming) {
      await update($, show, (s): Show => ({
        phase: 'done',
        move: 'done',
        line: pick(e.isAborted ? ABORT_LINES : DONE_LINES),
        n: s.n + 1,
      }))
      closeTimer = $.clock.after(CLOSE_AFTER_DONE_MS, async () => {
        await update($, show, (s): Show => ({ ...s, phase: 'idle', move: 'idle', line: pick(IDLE_LINES), n: s.n + 1 }))
      })
    }
    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.plugin !== 'cowboy-whip') return next(e)
    const { Box } = $.ui.resolve(e)
    const { Svg } = $.ui.resolve(e) as unknown as { Svg: ElementConstructor<SvgProps> }
    const s = await read($, show)
    if (s.move === 'idle') return <Box />
    return <Svg source={backdropSvg(s.move, s.line, s.n)} alt={`Cartoon cowboy: ${s.line}`} />
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const s = await read($, show)
    const chosen = await read($, pool)
    const moveKey = s.phase === 'idle' && s.move !== 'idle' && !MOVES.some(m => m.id === s.move) ? 'idle' : s.move
    const status =
      s.phase === 'working'
        ? 'Claude\u2019s takin\u2019 a while\u2026 encouragin\u2019 it.'
        : s.phase === 'done'
          ? 'Claude\u2019s back. Show\u2019s over, folks!'
          : `Rides in if Claude works past ${FIRST_MOVE_AFTER_MS / 1000}s.`

    const toggle = async (id: string) => {
      const next = await update($, pool, list =>
        list.includes(id) ? list.filter(x => x !== id) : [...list, id],
      )
      await $.store.set('pool', next)
    }

    const playNow = async (id: string) => {
        closeTimer?.cancel()
      await perform($, id, mainTurn ? 'working' : 'idle')
    }

    let stage
    if (e.surface === 'terminal') {
      const art = ASCII[moveKey] ?? []
      stage = (
        <Box flexDirection="column">
          <Text bold>{'\u201c' + s.line + '\u201d'}</Text>
          {art.map(l => (
            <Text>{l}</Text>
          ))}
        </Box>
      )
    } else {
      const { Svg } = $.ui.resolve(e) as unknown as { Svg: ElementConstructor<SvgProps> }
      stage = (
        <Svg
          source={drawMove(moveKey, s.line, s.n)}
          alt={`Stick-figure cowboy: ${moveById(moveKey).name}. He says: ${s.line}`}
          width={W}
          height={H}
          isInteractive
        />
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        {stage}
        <Text dimColor>{status}</Text>
        <Text bold>Moves</Text>
        {MOVES.map(m => {
          const inMix = chosen.includes(m.id)
          return (
            <Box key={m.id} flexDirection="row" gap={1}>
              <Button key={`play-${m.id}`} onPress={() => playNow(m.id)}>
                {'\u25b6 ' + m.name}
              </Button>
              <Button key={`mix-${m.id}`} onPress={() => toggle(m.id)}>
                {inMix ? '\u2713 in the mix' : '\u2717 sittin\u2019 out'}
              </Button>
            </Box>
          )
        })}
        <Button
          key="hush"
          onPress={async () => {
            stopTimers()
            await update($, show, (x): Show => ({ ...x, phase: 'idle', move: 'idle', line: 'Fine, fine. I\u2019ll hush.', n: x.n + 1 }))
          }}
        >
          Hush, cowboy
        </Button>
      </Box>
    )
  })
}
