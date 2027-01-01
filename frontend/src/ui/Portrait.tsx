import { useId } from 'react'

// Original drawings, not photos of anyone. Each is decoration beside a written name.
const people = {
  arun: { skin: '#B9794F', shade: '#9E6440', hair: '#1C1715', scrub: '#0F7C88', scrub2: '#0B626C', style: 'side', beard: false, glasses: false },
  siva: { skin: '#C08552', shade: '#A56D40', hair: '#17120F', scrub: '#2C5AA0', scrub2: '#224882', style: 'short', beard: false, glasses: true },
  nila: { skin: '#C98D62', shade: '#AE7449', hair: '#211816', scrub: '#2C5AA0', scrub2: '#224882', style: 'bun', beard: false, glasses: false },
  rahim: { skin: '#A96C45', shade: '#8E5735', hair: '#2A2523', scrub: '#3E6B5A', scrub2: '#305546', style: 'short', beard: true, glasses: false },
  meera: { skin: '#D8A27A', shade: '#BF8760', hair: '#2B1C16', scrub: '#8A3F5B', scrub2: '#6F3149', style: 'long', beard: false, glasses: true },
} as const

export function Portrait({ who, hold, className = '' }: { who: string; hold?: boolean; className?: string }) {
  const id = useId()
  if (!(who in people)) return null
  const p = people[who as keyof typeof people]
  const woman = p.style === 'bun' || p.style === 'long'
  const coat = `url(#${id})`
  const jaw = woman ? 'M142 138 C142 84 258 84 258 138 L256 176 C253 214 226 240 200 240 C174 240 147 214 144 176 Z'
    : 'M140 136 C140 82 260 82 260 136 L259 180 C256 216 230 244 200 244 C170 244 144 216 141 180 Z'
  const back = p.style === 'long' ? <path d="M118 150 C112 62 288 62 282 150 C284 200 292 236 300 268 C270 292 130 292 100 268 C108 236 116 200 118 150Z" fill={p.hair}/>
    : p.style === 'bun' ? <><circle cx="200" cy="52" r="31" fill={p.hair}/><path d="M130 142 C126 62 274 62 270 142 L264 196 L136 196Z" fill={p.hair}/></> : null
  const front = {
    side: <path d="M134 148 C124 82 156 50 206 52 C262 52 280 92 266 150 C262 138 258 126 252 116 C222 118 190 110 172 94 C164 112 148 122 142 128 C138 134 136 142 134 148Z" fill={p.hair}/>,
    short: <path d="M136 146 C128 84 160 58 202 58 C246 58 274 86 264 146 C260 132 258 122 250 112 C232 100 168 100 150 112 C142 122 140 132 136 146Z" fill={p.hair}/>,
    bun: <path d="M136 150 C130 88 160 62 200 62 C240 62 270 88 264 150 C256 122 236 100 196 96 C166 104 144 124 136 150Z" fill={p.hair}/>,
    long: <path d="M134 168 C124 92 156 62 204 62 C250 62 276 92 266 168 C262 136 246 112 222 92 C200 116 158 122 146 134 C140 144 136 156 134 168Z" fill={p.hair}/>,
  }[p.style]
  return (
    <svg viewBox="0 0 400 500" aria-hidden="true" className={className}>
  <defs><linearGradient id={id} x1="0" x2="1" y1="0" y2=".3"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#E4EDEF"/></linearGradient></defs>
  {back}
  <path d="M166 214 L166 284 L234 284 L234 214Z" fill={p.shade}/><path d="M166 250 L200 322 L234 250 L234 284 L200 340 L166 284Z" fill={p.skin}/>
  <path d="M166 262 L234 262 L200 336Z" fill={p.skin}/><path d="M166 240 L234 240 L234 262 Q200 290 166 262Z" fill={p.shade}/>
  <path d="M40 500 C40 360 62 312 120 292 L168 272 L200 338 L232 272 L280 292 C338 312 360 360 360 500Z" fill={p.scrub}/>
  <path d="M166 268 L200 340 L234 268 L244 276 L200 366 L156 276Z" fill={p.scrub2}/><path d="M168 258 L232 258 L200 334Z" fill={p.skin}/><path d="M168 240 L232 240 L232 260 Q200 284 168 260Z" fill={p.shade}/>
  <path d="M26 500 C26 362 52 314 116 292 L158 274 C150 330 160 410 176 500Z" fill={coat}/>
  <path d="M374 500 C374 362 348 314 284 292 L242 274 C250 330 240 410 224 500Z" fill={coat}/>
  <path d="M158 272 L134 288 L120 342 L142 350 L128 366 L172 470 C158 400 152 330 158 272Z" fill="#fff" stroke="#C9D7DB" strokeWidth="2.500" strokeLinejoin="round"/>
  <path d="M242 272 L266 288 L280 342 L258 350 L272 366 L228 470 C242 400 248 330 242 272Z" fill="#F7FAFB" stroke="#C9D7DB" strokeWidth="2.500" strokeLinejoin="round"/>
  <path d="M84 500 C86 456 84 430 78 404 M316 500 C314 456 316 430 322 404" stroke="#C9D7DB" strokeWidth="3" fill="none" strokeLinecap="round"/>
  {!hold && <><rect x="278" y="398" width="50" height="58" rx="4" fill="none" stroke="#C9D7DB" strokeWidth="3"/><rect x="290" y="382" width="6" height="34" rx="3" fill="#0A6470"/><rect x="302" y="386" width="6" height="30" rx="3" fill="#E0573E"/></>}
  <rect x="84" y="384" width="50" height="34" rx="5" fill="#fff" stroke="#B9CACF" strokeWidth="2"/><circle cx="97" cy="399" r="6" fill={p.scrub}/><rect x="108" y="394" width="20" height="4" rx="2" fill="#8FA5AC"/><rect x="108" y="402" width="14" height="4" rx="2" fill="#C2D0D4"/>
  <path d="M150 276 C138 320 150 356 172 372 C190 384 212 380 226 360 C246 334 260 312 250 276" fill="none" stroke="#17343C" strokeWidth="9" strokeLinecap="round"/>
  <path d="M176 374 C172 396 168 404 166 420" fill="none" stroke="#17343C" strokeWidth="9" strokeLinecap="round"/>
  <circle cx="165" cy="432" r="17" fill="#AEBFC5"/><circle cx="165" cy="432" r="11" fill="#E6EEF0"/><circle cx="165" cy="432" r="17" fill="none" stroke="#7E949B" strokeWidth="2.500"/>
  <ellipse cx="139" cy="164" rx="11" ry="18" fill={p.shade}/><ellipse cx="261" cy="164" rx="11" ry="18" fill={p.shade}/>{woman && <><circle cx="140" cy="190" r="4" fill="#E9C46A"/><circle cx="260" cy="190" r="4" fill="#E9C46A"/></>}
  <ellipse cx="200" cy="128" rx={woman ? 58 : 60} ry="48" fill={p.skin}/><path d={jaw} fill={p.skin}/>
  {p.beard && <><path d="M141 172 C144 222 168 246 200 246 C232 246 256 222 259 172 C252 190 240 196 226 192 C212 186 188 186 174 192 C160 196 148 190 141 172Z" fill={p.hair}/><path d="M182 205 Q200 217 218 205 Q200 211 182 205Z" fill="#fff" opacity=".92"/></>}
  {front}
  <path d="M159 144 Q172 135 186 142 M214 142 Q228 135 241 144" stroke={p.hair} strokeWidth={woman ? 4.5 : 6} fill="none" strokeLinecap="round"/>
  <ellipse cx="173" cy="162" rx="5.500" ry="6.500" fill="#1D1614"/><ellipse cx="227" cy="162" rx="5.500" ry="6.500" fill="#1D1614"/><circle cx="175" cy="159.500" r="1.800" fill="#fff"/><circle cx="229" cy="159.500" r="1.800" fill="#fff"/>
  {woman && <path d="M164 158 Q172 150 182 157 M218 157 Q228 150 236 158" stroke="#1D1614" strokeWidth="3" fill="none" strokeLinecap="round"/>}
  <path d="M201 164 C204 176 209 183 202 188 C199 189.500 195 189 193 187" stroke={p.shade} strokeWidth="3.500" fill="none" strokeLinecap="round"/>
  
  {!p.beard && (woman ? <><path d="M181 204 Q200 222 219 204 Q200 209 181 204Z" fill="#fff"/><path d="M179 203 Q200 211 221 203" fill="none" stroke="#8C3F36" strokeWidth="3" strokeLinecap="round"/><path d="M183 207 Q200 225 217 207" fill="none" stroke="#8C3F36" strokeWidth="3" strokeLinecap="round"/></>
    : <><path d="M178 206 Q200 226 222 206 Q200 212 178 206Z" fill="#fff"/><path d="M178 206 Q200 226 222 206" fill="none" stroke={p.shade} strokeWidth="3" strokeLinecap="round"/></>)}
  {p.glasses && <><g fill="#fff" fillOpacity=".18" stroke="#22343B" strokeWidth="4"><rect x="153" y="146" width="40" height="32" rx="13"/><rect x="207" y="146" width="40" height="32" rx="13"/></g><path d="M193 158 q7 -5 14 0 M153 156 L142 152 M247 156 L258 152" stroke="#22343B" strokeWidth="4" fill="none"/></>}
  {hold && <>   <g><rect x="196" y="352" width="128" height="160" rx="10" transform="rotate(-8 260 430)" fill="#0D2F37"/><rect x="206" y="363" width="108" height="140" rx="5" transform="rotate(-8 260 430)" fill="#F7FBFB"/>
   <g transform="rotate(-8 260 430)"><rect x="234" y="345" width="52" height="18" rx="6" fill="#9FB3B9"/><rect x="220" y="384" width="54" height="7" rx="3.500" fill="#0F7C88"/><rect x="220" y="402" width="80" height="6" rx="3" fill="#CBD9DC"/><rect x="220" y="416" width="68" height="6" rx="3" fill="#CBD9DC"/><path d="M220 448 h14 l6 -14 l9 26 l7 -18 l4 6 h38" fill="none" stroke="#E0573E" strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round"/></g>
   <path d="M62 500 C66 470 84 448 120 440 L204 424 C214 423 219 444 210 449 L150 486 L140 500Z" fill="#F4F8F9"/><path d="M62 500 C66 470 84 448 120 440 L204 424" fill="none" stroke="#C9D7DB" strokeWidth="3"/>
   <path d="M203 423 C218 414 236 412 248 416 C256 419 254 428 246 428 C254 429 254 439 245 439 C251 441 249 450 240 449 C244 453 240 459 233 458 C222 457 214 452 207 448Z" fill={p.skin}/></g></>}
    </svg>
  )
}
