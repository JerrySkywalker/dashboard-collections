import { Check, Copy, Download, Eye, EyeOff, QrCode, ShieldAlert, ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/* ============================================================================
 * Pure TypeScript ISO/IEC 18004 QR Code Matrix Encoder (Byte Mode, ECC Level M)
 * Zero external dependencies, zero network/CDN calls, supports Versions 1–15
 * (up to 412 UTF-8 bytes) with enforced quiet zone >= 4 modules.
 * ============================================================================ */

export const QR_MAX_BYTES = 412

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1])
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]!
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = next[j]! ^ poly[j]!
      next[j + 1] = next[j + 1]! ^ gfMul(poly[j]!, factor)
    }
    poly = next
  }
  return poly
}

function rsComputeEcc(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen)
  const rem = new Uint8Array(ecLen)
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i]! ^ rem[0]!
    rem.copyWithin(0, 1)
    rem[ecLen - 1] = 0
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j += 1) {
        rem[j] = rem[j]! ^ gfMul(gen[j + 1]!, factor)
      }
    }
  }
  return rem
}

interface QrVersionSpec {
  version: number
  /** [totalDataCodewords, ecPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2] */
  totalData: number
  ecPerBlock: number
  g1Blocks: number
  g1Data: number
  g2Blocks: number
  g2Data: number
  alignCenters: readonly number[]
}

// ISO/IEC 18004 Table 9 — ECC Level M (15% recovery), Versions 1..15
const QR_M_SPECS: readonly QrVersionSpec[] = [
  { version: 1, totalData: 16, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, alignCenters: [] },
  { version: 2, totalData: 28, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, alignCenters: [6, 18] },
  { version: 3, totalData: 44, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, alignCenters: [6, 22] },
  { version: 4, totalData: 64, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, alignCenters: [6, 26] },
  { version: 5, totalData: 86, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, alignCenters: [6, 30] },
  { version: 6, totalData: 108, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, alignCenters: [6, 34] },
  { version: 7, totalData: 124, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, alignCenters: [6, 22, 38] },
  { version: 8, totalData: 154, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, alignCenters: [6, 24, 42] },
  { version: 9, totalData: 182, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, alignCenters: [6, 26, 46] },
  { version: 10, totalData: 216, ecPerBlock: 26, g1Blocks: 4, g1Data: 43, g2Blocks: 1, g2Data: 44, alignCenters: [6, 28, 50] },
  { version: 11, totalData: 254, ecPerBlock: 30, g1Blocks: 1, g1Data: 50, g2Blocks: 4, g2Data: 51, alignCenters: [6, 30, 54] },
  { version: 12, totalData: 290, ecPerBlock: 22, g1Blocks: 6, g1Data: 36, g2Blocks: 2, g2Data: 37, alignCenters: [6, 32, 58] },
  { version: 13, totalData: 334, ecPerBlock: 22, g1Blocks: 8, g1Data: 37, g2Blocks: 1, g2Data: 38, alignCenters: [6, 34, 62] },
  { version: 14, totalData: 365, ecPerBlock: 24, g1Blocks: 4, g1Data: 40, g2Blocks: 5, g2Data: 41, alignCenters: [6, 26, 46, 66] },
  { version: 15, totalData: 415, ecPerBlock: 24, g1Blocks: 5, g1Data: 41, g2Blocks: 5, g2Data: 42, alignCenters: [6, 26, 48, 70] },
]

// Precomputed 15-bit format info for ECC Level M (00) + masks 0..7 (with BCH + 0x5412 XOR)
const FORMAT_BITS_M: readonly number[] = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
]

// Exact ISO/IEC 18004 BCH(18,6) version information for versions >= 7 (G(x) = 0x1f25)
function computeVersionBits(version: number): number | undefined {
  if (version < 7) return undefined
  let rem = version << 12
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12)
  }
  return (version << 12) | rem
}

export interface QrMatrix {
  version: number
  size: number
  modules: boolean[][]
}

function appendBits(bits: number[], value: number, len: number): void {
  for (let i = len - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1)
  }
}

function maskPredicate(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  }
}

function computePenalty(grid: boolean[][]): number {
  const n = grid.length
  let penalty = 0
  for (let r = 0; r < n; r += 1) {
    let run = 1
    for (let c = 1; c < n; c += 1) {
      if (grid[r]![c] === grid[r]![c - 1]) {
        run += 1
        if (run === 5) penalty += 3
        else if (run > 5) penalty += 1
      } else {
        run = 1
      }
    }
  }
  for (let c = 0; c < n; c += 1) {
    let run = 1
    for (let r = 1; r < n; r += 1) {
      if (grid[r]![c] === grid[r - 1]![c]) {
        run += 1
        if (run === 5) penalty += 3
        else if (run > 5) penalty += 1
      } else {
        run = 1
      }
    }
  }
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = grid[r]![c]
      if (v === grid[r]![c + 1] && v === grid[r + 1]![c] && v === grid[r + 1]![c + 1]) {
        penalty += 3
      }
    }
  }
  let dark = 0
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (grid[r]![c]) dark += 1
    }
  }
  const pct = Math.abs((dark * 100) / (n * n) - 50)
  penalty += Math.floor(pct / 5) * 10
  return penalty
}

/**
 * Encode a UTF-8 string into an ISO/IEC 18004 QR Code matrix (Byte mode, ECC Level M).
 */
export function encodeQrMatrix(value: string): QrMatrix {
  const bytes = new TextEncoder().encode(value)
  const spec = QR_M_SPECS.find((s) => {
    const countBits = s.version <= 9 ? 8 : 16
    const overheadBits = 4 + countBits
    return Math.ceil((overheadBits + bytes.length * 8) / 8) <= s.totalData
  })
  if (!spec) {
    throw new RangeError(`QR payload exceeds capacity (${bytes.length} bytes; max ${QR_MAX_BYTES} bytes for v15-M)`)
  }

  const bits: number[] = []
  appendBits(bits, 0b0100, 4) // Byte mode
  appendBits(bits, bytes.length, spec.version <= 9 ? 8 : 16)
  for (const b of bytes) appendBits(bits, b, 8)
  const totalBits = spec.totalData * 8
  appendBits(bits, 0, Math.min(4, totalBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)
  let padToggle = 0
  while (bits.length < totalBits) {
    appendBits(bits, padToggle === 0 ? 0xec : 0x11, 8)
    padToggle ^= 1
  }

  const dataCw = new Uint8Array(spec.totalData)
  for (let i = 0; i < spec.totalData; i += 1) {
    let byte = 0
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i * 8 + b]!
    dataCw[i] = byte
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = []
  const eccBlocks: Uint8Array[] = []
  let offset = 0
  for (let i = 0; i < spec.g1Blocks; i += 1) {
    const blk = dataCw.slice(offset, offset + spec.g1Data)
    offset += spec.g1Data
    dataBlocks.push(blk)
    eccBlocks.push(rsComputeEcc(blk, spec.ecPerBlock))
  }
  for (let i = 0; i < spec.g2Blocks; i += 1) {
    const blk = dataCw.slice(offset, offset + spec.g2Data)
    offset += spec.g2Data
    dataBlocks.push(blk)
    eccBlocks.push(rsComputeEcc(blk, spec.ecPerBlock))
  }

  const finalCodewords: number[] = []
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data)
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCodewords.push(blk[i]!)
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ecc of eccBlocks) finalCodewords.push(ecc[i]!)
  }

  const size = spec.version * 4 + 17
  const isFunc = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const base = Array.from({ length: size }, () => Array<boolean>(size).fill(false))

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return
    base[r]![c] = dark
    isFunc[r]![c] = true
  }

  const placeFinder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = row + dr
        const c = col + dc
        if (r < 0 || c < 0 || r >= size || c >= size) continue
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        setFunc(r, c, inOuter && (onBorder || inCore))
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }

  // Alignment patterns
  const centers = spec.alignCenters
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const cr = centers[i]!
      const cc = centers[j]!
      if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) {
        continue
      }
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFunc(cr + dr, cc + dc, dist === 2 || dist === 0)
        }
      }
    }
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunc[8]![i]) setFunc(8, i, false)
    if (!isFunc[i]![8]) setFunc(i, 8, false)
  }
  for (let i = size - 8; i < size; i += 1) {
    if (!isFunc[8]![i]) setFunc(8, i, false)
    if (!isFunc[i]![8]) setFunc(i, 8, false)
  }
  setFunc(size - 8, 8, true)

  // Version info for versions >= 7
  const vBits = computeVersionBits(spec.version)
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >>> i) & 1) === 1
      const a = Math.floor(i / 3)
      const b = size - 11 + (i % 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }

  // Place data bits in zigzag columns
  const dataBits: number[] = []
  for (const cw of finalCodewords) appendBits(dataBits, cw, 8)
  let bitIdx = 0
  let upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right -= 1
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx
        if (!isFunc[r]![c]) {
          base[r]![c] = bitIdx < dataBits.length ? dataBits[bitIdx++] === 1 : false
        }
      }
    }
    upward = !upward
  }

  const writeFormat = (grid: boolean[][], mask: number) => {
    const f = FORMAT_BITS_M[mask]!
    const bit = (i: number) => ((f >>> i) & 1) === 1
    for (let i = 0; i <= 5; i += 1) grid[i]![8] = bit(i)
    grid[7]![8] = bit(6)
    grid[8]![8] = bit(7)
    grid[8]![7] = bit(8)
    for (let i = 9; i < 15; i += 1) grid[8]![14 - i] = bit(i)

    for (let i = 0; i < 8; i += 1) grid[8]![size - 1 - i] = bit(i)
    for (let i = 8; i < 15; i += 1) grid[size - 15 + i]![8] = bit(i)
    grid[size - 8]![8] = true
  }

  let bestGrid = base
  let bestPenalty = Number.POSITIVE_INFINITY
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (isFunc[r]![c] ? val : maskPredicate(mask, r, c) ? !val : val)),
    )
    writeFormat(candidate, mask)
    const p = computePenalty(candidate)
    if (p < bestPenalty) {
      bestPenalty = p
      bestGrid = candidate
    }
  }

  return { version: spec.version, size, modules: bestGrid }
}

/* ============================================================================
 * QRDisplay — Generic local SVG + PNG QR renderer (quiet zone >= 4 modules)
 * ============================================================================ */

export interface QRDisplayProps {
  /** Value to encode locally. Never transmitted to any external service. */
  value: string | null | undefined
  /** Quiet zone width in modules (enforced >= 4 per ISO/IEC 18004). */
  quietZone?: number
  /** Rendered visual size in CSS px (default 208). */
  sizePx?: number
  label?: string
  downloadLabel?: string
  downloadFilename?: string
  emptyLabel?: string
  errorLabel?: string
  notice?: string
}

export function QRDisplay({
  value,
  quietZone = 4,
  sizePx = 208,
  label = 'QR code',
  downloadLabel = 'Save PNG',
  downloadFilename = 'qr-code.png',
  emptyLabel = 'No value to encode',
  errorLabel = 'Payload exceeds local QR capacity. Copy the link or export a static snapshot instead.',
  notice,
}: QRDisplayProps) {
  const qz = Math.max(4, Math.floor(quietZone))
  const encoded = useMemo<{ matrix: QrMatrix | null; errorCode: string | null; byteLength: number }>(() => {
    if (!value) return { matrix: null, errorCode: null, byteLength: 0 }
    const byteLength = new TextEncoder().encode(value).length
    try {
      return { matrix: encodeQrMatrix(value), errorCode: null, byteLength }
    } catch {
      // Never truncate or show a partial/fake QR, and never echo the raw secret payload.
      return { matrix: null, errorCode: 'capacity_exceeded', byteLength }
    }
  }, [value])
  const matrix = encoded.matrix

  const handleDownloadPng = useCallback(() => {
    if (!matrix || typeof document === 'undefined') return
    const totalMods = matrix.size + qz * 2
    const scale = Math.max(6, Math.ceil(384 / totalMods))
    const px = totalMods * scale
    const canvas = document.createElement('canvas')
    canvas.width = px
    canvas.height = px
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, px, px)
    ctx.fillStyle = '#000000'
    for (let r = 0; r < matrix.size; r += 1) {
      for (let c = 0; c < matrix.size; c += 1) {
        if (matrix.modules[r]![c]) {
          ctx.fillRect((c + qz) * scale, (r + qz) * scale, scale, scale)
        }
      }
    }
    canvas.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = downloadFilename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }, [matrix, qz, downloadFilename])

  if (encoded.errorCode) {
    return (
      <div
        className="dc-qr-error"
        role="alert"
        data-qr-error={encoded.errorCode}
        data-qr-bytes={encoded.byteLength}
        data-qr-max-bytes={QR_MAX_BYTES}
      >
        <ShieldAlert size={18} aria-hidden="true" />
        <div>
          <strong>{errorLabel}</strong>
          <span className="dc-muted"> ({encoded.byteLength} B / max {QR_MAX_BYTES} B)</span>
        </div>
      </div>
    )
  }

  if (!matrix) {
    return (
      <div className="dc-qr-empty" role="status">
        <QrCode size={18} aria-hidden="true" />
        <span>{emptyLabel}</span>
      </div>
    )
  }

  const total = matrix.size + qz * 2
  const pathParts: string[] = []
  for (let r = 0; r < matrix.size; r += 1) {
    for (let c = 0; c < matrix.size; c += 1) {
      if (matrix.modules[r]![c]) {
        pathParts.push(`M${c + qz},${r + qz}h1v1h-1z`)
      }
    }
  }

  return (
    <div className="dc-qr-box" data-qr-version={matrix.version} data-qr-quiet-zone={qz}>
      <div
        className="dc-qr-frame"
        style={{ ['--dc-qr-max-size' as string]: `${sizePx}px` }}
      >
        <svg
          className="dc-qr-svg"
          data-testid="dc-qr-svg"
          viewBox={`0 0 ${total} ${total}`}
          role="img"
          aria-label={label}
          shapeRendering="crispEdges"
        >
          <rect x={0} y={0} width={total} height={total} fill="#ffffff" />
          <path d={pathParts.join('')} fill="#000000" />
        </svg>
      </div>
      <div className="dc-qr-actions">
        <button type="button" className="dc-button" onClick={handleDownloadPng}>
          <Download size={14} aria-hidden="true" />
          <span>{downloadLabel}</span>
        </button>
      </div>
      {notice && <p className="dc-qr-notice">{notice}</p>}
    </div>
  )
}

/* ============================================================================
 * SecretReveal — Generic masked secret viewer with auto-clear on blur/timeout
 * Zero persistence, zero network calls, zero domain coupling.
 * ============================================================================ */

export interface SecretRevealProps {
  label: string
  /** Ephemeral revealed secret value (null/undefined when masked or cleared). */
  value: string | null | undefined
  /** Scope identifier: changing this immediately clears any revealed display. */
  scopeKey?: string
  /** Auto-clear timeout in seconds (default 60). */
  autoClearSec?: number
  /** Clear automatically when browser tab loses focus or visibility (default true). */
  clearOnBlur?: boolean
  loading?: boolean
  disabled?: boolean
  onReveal?: () => void | Promise<void>
  onClear?: () => void
  /** Called if blur/visibility/scope/unmount happens while a reveal request is in-flight. */
  onAbortPending?: () => void
  revealLabel?: string
  hideLabel?: string
  copyLabel?: string
  copiedLabel?: string
  warningNotice?: string
  remainingLabel?: (sec: number) => string
}

export function SecretReveal({
  label,
  value,
  scopeKey,
  autoClearSec = 60,
  clearOnBlur = true,
  loading = false,
  disabled = false,
  onReveal,
  onClear,
  onAbortPending,
  revealLabel = 'Reveal',
  hideLabel = 'Hide & Clear',
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  warningNotice,
  remainingLabel = (s) => `Auto-clears in ${s}s`,
}: SecretRevealProps) {
  const [copied, setCopied] = useState(false)
  const [remaining, setRemaining] = useState<number>(0)
  const onClearRef = useRef(onClear)
  onClearRef.current = onClear
  const onAbortPendingRef = useRef(onAbortPending)
  onAbortPendingRef.current = onAbortPending
  const prevScopeRef = useRef(scopeKey)
  const loadingRef = useRef(loading)
  loadingRef.current = loading

  const revealed = Boolean(value)

  // Clear and abort any in-flight reveal immediately on scope change
  useEffect(() => {
    if (prevScopeRef.current !== scopeKey) {
      prevScopeRef.current = scopeKey
      setCopied(false)
      setRemaining(0)
      if (loadingRef.current) onAbortPendingRef.current?.()
      onClearRef.current?.()
    }
  }, [scopeKey])

  // Auto-clear timer
  useEffect(() => {
    if (!revealed || autoClearSec <= 0) {
      setRemaining(0)
      return
    }
    setRemaining(autoClearSec)
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(id)
          setCopied(false)
          onClearRef.current?.()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [revealed, value, autoClearSec])

  // Clear AND abort pending async reveal on window blur / tab hidden (P0-04 / R05)
  useEffect(() => {
    if ((!revealed && !loading) || !clearOnBlur || typeof window === 'undefined') return
    const clearNow = () => {
      setCopied(false)
      setRemaining(0)
      if (loadingRef.current) onAbortPendingRef.current?.()
      onClearRef.current?.()
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') clearNow()
    }
    window.addEventListener('blur', clearNow)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('blur', clearNow)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [revealed, loading, clearOnBlur])

  // Clear and abort pending on unmount
  useEffect(() => {
    return () => {
      if (loadingRef.current) onAbortPendingRef.current?.()
      onClearRef.current?.()
    }
  }, [])

  const handleCopy = useCallback(async () => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard may be restricted */
    }
  }, [value])

  return (
    <div className="dc-secret-reveal" data-revealed={revealed ? 'true' : 'false'}>
      <div className="dc-secret-reveal-head">
        <span className="dc-secret-reveal-label">{label}</span>
        {revealed && remaining > 0 && (
          <span className="dc-secret-countdown" role="timer" aria-live="off">
            {remainingLabel(remaining)}
          </span>
        )}
      </div>
      <div className="dc-secret-reveal-row">
        <code className="dc-secret-value" data-testid="dc-secret-value">
          {revealed ? value : '••••••••••••••••••••••••••••••••'}
        </code>
        {!revealed ? (
          <button
            type="button"
            className="dc-button dc-primary"
            disabled={disabled || loading}
            onClick={() => void onReveal?.()}
          >
            <Eye size={14} aria-hidden="true" />
            <span>{revealLabel}</span>
          </button>
        ) : (
          <>
            <button type="button" className="dc-button" onClick={() => void handleCopy()}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? copiedLabel : copyLabel}</span>
            </button>
            <button
              type="button"
              className="dc-button"
              onClick={() => {
                setCopied(false)
                setRemaining(0)
                onClear?.()
              }}
            >
              <EyeOff size={14} aria-hidden="true" />
              <span>{hideLabel}</span>
            </button>
          </>
        )}
      </div>
      {warningNotice && (
        <p className="dc-secret-warning">
          <ShieldAlert size={13} aria-hidden="true" />
          <span>{warningNotice}</span>
        </p>
      )}
    </div>
  )
}

/* ============================================================================
 * Wizard / Stepper — Generic compact multi-step flow preserving draft state
 * ============================================================================ */

export interface WizardStep {
  id: string
  title: string
  description?: string
  canProceed?: boolean
  content: ReactNode
}

export interface WizardProps {
  steps: readonly WizardStep[]
  activeIndex: number
  onStepChange: (index: number) => void
  onFinish?: () => void
  backLabel?: string
  nextLabel?: string
  finishLabel?: string
  submitting?: boolean
}

export function Wizard({
  steps,
  activeIndex,
  onStepChange,
  onFinish,
  backLabel = 'Back',
  nextLabel = 'Next',
  finishLabel = 'Confirm',
  submitting = false,
}: WizardProps) {
  const safeIdx = Math.max(0, Math.min(steps.length - 1, activeIndex))
  const current = steps[safeIdx]
  if (!current) return null
  const isFirst = safeIdx === 0
  const isLast = safeIdx === steps.length - 1
  const canProceed = current.canProceed !== false && !submitting

  return (
    <div className="dc-wizard">
      <ol className="dc-stepper" aria-label="Steps">
        {steps.map((step, idx) => {
          const state = idx < safeIdx ? 'done' : idx === safeIdx ? 'active' : 'pending'
          return (
            <li key={step.id} className={`dc-step dc-step-${state}`} aria-current={idx === safeIdx ? 'step' : undefined}>
              <button
                type="button"
                className="dc-step-btn"
                disabled={idx > safeIdx}
                onClick={() => idx < safeIdx && onStepChange(idx)}
              >
                <span className="dc-step-num">{idx < safeIdx ? '✓' : idx + 1}</span>
                <span className="dc-step-title">{step.title}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <div className="dc-wizard-body">
        {current.description && <p className="dc-muted">{current.description}</p>}
        {current.content}
      </div>
      <div className="dc-wizard-footer">
        <button
          type="button"
          className="dc-button"
          disabled={isFirst || submitting}
          onClick={() => onStepChange(safeIdx - 1)}
        >
          <ChevronLeft size={14} aria-hidden="true" />
          <span>{backLabel}</span>
        </button>
        {isLast ? (
          <button
            type="button"
            className="dc-button dc-primary"
            disabled={!canProceed}
            onClick={() => onFinish?.()}
          >
            <span>{finishLabel}</span>
          </button>
        ) : (
          <button
            type="button"
            className="dc-button dc-primary"
            disabled={!canProceed}
            onClick={() => onStepChange(safeIdx + 1)}
          >
            <span>{nextLabel}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
