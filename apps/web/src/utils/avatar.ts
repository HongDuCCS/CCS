/**
 * 根据用户名生成确定性头像（identicon），用于没有上传头像的用户。
 * 同一个 seed 永远得到同一张图；5×5 镜像像素、色相由哈希决定。
 */
export function generateAvatar(seed: string, size = 96): string {
  const key = seed.trim() || 'ccs'
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }

  const next = () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // 冷色系调色板，避免随机出刺眼的红/黄，也更贴近站点的克莱因蓝
  const hues = [207, 218, 232, 246, 262, 188]
  const hue = hues[Math.floor(next() * hues.length)]
  const bg = `hsl(${hue}, 32%, 87%)`
  const fg = `hsl(${hue}, 46%, 30%)`

  const rects: string[] = []
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      if (next() <= 0.52) continue
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`)
      const mirrored = 4 - x
      if (mirrored !== x) {
        rects.push(`<rect x="${mirrored}" y="${y}" width="1" height="1"/>`)
      }
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" width="${size}" height="${size}" shape-rendering="crispEdges">` +
    `<rect width="5" height="5" fill="${bg}"/>` +
    `<g fill="${fg}">${rects.join('')}</g>` +
    `</svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
