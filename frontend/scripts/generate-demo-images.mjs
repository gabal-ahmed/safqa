import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const outputDir = path.resolve(scriptDir, '..', 'public', 'demo')

const images = [
  { name: 'headphones', title: 'WH-1000XM5', subtitle: 'Wireless headphones', from: '#101826', to: '#24406b', accent: '#9fc0ff', art: 'headphones' },
  { name: 'camera', title: 'EOS R6', subtitle: 'Mirrorless camera', from: '#1a1724', to: '#4b355e', accent: '#e3b6ff', art: 'camera' },
  { name: 'rug', title: 'Persian rug', subtitle: 'Hand-knotted wool', from: '#231610', to: '#6b3f2a', accent: '#f0c99b', art: 'rug' },
  { name: 'laptop', title: 'MacBook Air M3', subtitle: '13-inch, 16GB / 512GB', from: '#0e1a20', to: '#24505b', accent: '#9fe6e0', art: 'laptop' },
  { name: 'watch', title: 'Datejust', subtitle: 'Automatic wristwatch', from: '#211c0f', to: '#6d5820', accent: '#ffe39a', art: 'watch' },
  { name: 'phone', title: 'iPhone 15 Pro', subtitle: 'Natural titanium', from: '#151a1c', to: '#3c4b4f', accent: '#d6e3e6', art: 'phone' },
  { name: 'bid-a', title: 'Auction A', subtitle: 'Long-running test lot', from: '#121b2e', to: '#303f7a', accent: '#b7c8ff', art: 'tag' },
  { name: 'bid-b', title: 'Auction B', subtitle: 'Second test lot', from: '#25152b', to: '#63365f', accent: '#f2b8e4', art: 'tag' },
]

function artMarkup(kind, accent) {
  switch (kind) {
    case 'headphones':
      return `<path d="M340 500a260 260 0 0 1 520 0" fill="none" stroke="${accent}" stroke-width="34" stroke-linecap="round" opacity=".85"/>
        <rect x="300" y="470" width="110" height="210" rx="52" fill="${accent}" opacity=".9"/>
        <rect x="790" y="470" width="110" height="210" rx="52" fill="${accent}" opacity=".9"/>`
    case 'camera':
      return `<rect x="310" y="390" width="580" height="330" rx="48" fill="${accent}" opacity=".82"/>
        <circle cx="600" cy="555" r="130" fill="#111827" opacity=".8"/>
        <circle cx="600" cy="555" r="78" fill="${accent}" opacity=".55"/>
        <rect x="410" y="330" width="180" height="70" rx="24" fill="${accent}" opacity=".7"/>`
    case 'rug':
      return `<rect x="330" y="300" width="540" height="440" rx="18" fill="${accent}" opacity=".78"/>
        <rect x="370" y="340" width="460" height="360" rx="10" fill="none" stroke="#241610" stroke-width="18" opacity=".6"/>
        <path d="M600 360 690 520 600 680 510 520Z" fill="#241610" opacity=".45"/>`
    case 'laptop':
      return `<rect x="280" y="330" width="640" height="380" rx="28" fill="${accent}" opacity=".8"/>
        <rect x="315" y="365" width="570" height="310" rx="12" fill="#101820" opacity=".72"/>
        <path d="M240 730h720l-60 54H300Z" fill="${accent}" opacity=".85"/>`
    case 'watch':
      return `<rect x="545" y="260" width="110" height="520" rx="40" fill="${accent}" opacity=".75"/>
        <circle cx="600" cy="520" r="190" fill="${accent}" opacity=".9"/>
        <circle cx="600" cy="520" r="145" fill="#17150f" opacity=".75"/>
        <path d="M600 430v95l65 40" fill="none" stroke="${accent}" stroke-width="16" stroke-linecap="round"/>`
    case 'phone':
      return `<rect x="460" y="250" width="280" height="560" rx="54" fill="${accent}" opacity=".85"/>
        <rect x="485" y="280" width="230" height="500" rx="38" fill="#13191b" opacity=".75"/>
        <rect x="520" y="310" width="160" height="40" rx="20" fill="#13191b" opacity=".9"/>`
    default:
      return `<path d="M350 320h440l120 120-120 120H350L230 440Z" fill="${accent}" opacity=".82"/>
        <circle cx="600" cy="440" r="58" fill="#111827" opacity=".7"/>`
  }
}

const svgFor = (image) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${image.from}"/>
      <stop offset="100%" stop-color="${image.to}"/>
    </linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".10"/>
      <stop offset="100%" stop-color="#000000" stop-opacity=".25"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="900" fill="url(#bg)"/>
  <rect width="1200" height="900" fill="url(#shade)"/>
  <circle cx="1010" cy="150" r="260" fill="${image.accent}" opacity=".07"/>
  <circle cx="130" cy="790" r="220" fill="${image.accent}" opacity=".06"/>
  ${artMarkup(image.art, image.accent)}
  <text x="80" y="780" fill="#ffffff" font-family="Arial, sans-serif" font-size="62" font-weight="700">${image.title}</text>
  <text x="82" y="832" fill="#ffffff" fill-opacity=".68" font-family="Arial, sans-serif" font-size="30">${image.subtitle}</text>
</svg>`

await mkdir(outputDir, { recursive: true })

await Promise.all(
  images.map(async (image) => {
    const target = path.join(outputDir, `${image.name}.webp`)
    await sharp(Buffer.from(svgFor(image))).webp({ quality: 86 }).toFile(target)
    console.log(`Generated public/demo/${image.name}.webp`)
  }),
)

console.log(`Demo image set ready in ${outputDir}`)
