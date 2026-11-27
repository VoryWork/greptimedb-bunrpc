// 把 wasm 编码器与许可证拷进 dist —— 运行时通过 import.meta.url 相对定位 dist/encoder.wasm
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
mkdirSync(resolve(root, 'dist'), { recursive: true })
copyFileSync(resolve(root, 'wasm/encoder.wasm'), resolve(root, 'dist/encoder.wasm'))
console.log('[gtdb-rpc] copied wasm/encoder.wasm -> dist/encoder.wasm')
