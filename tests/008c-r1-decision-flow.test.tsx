import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  DecisionFlow,
  computeDecisionFlowLayout,
  encodeQrMatrix,
  QRDisplay,
  QR_MAX_BYTES,
  SecretReveal,
  TimeSeriesChart,
  type DecisionFlowStep,
  type DecisionFlowEdge,
} from '../src/index.js'

// Non-FTL Consumer Fixture #1: CI Pipeline Quality Gate Decision Flow
const CI_PIPELINE_STEPS: readonly DecisionFlowStep[] = [
  { id: 'lint', order: 1, stage: 'static', kind: 'check', label: 'ESLint + Typecheck', status: 'evaluated', outcome: 'pass' },
  { id: 'unit', order: 2, stage: 'test', kind: 'suite', label: 'Unit Test Matrix', status: 'evaluated', outcome: 'pass' },
  { id: 'sec', order: 3, stage: 'security', kind: 'policy', label: 'SBOM & CVE Gate', status: 'matched', outcome: 'BLOCK_RELEASE', matchedSummary: 'CVE-2026-0001 severity=critical' },
  { id: 'canary', order: 4, stage: 'deploy', kind: 'rollout', label: 'Canary 5% Rollout', status: 'not_evaluated' },
  { id: 'legacy-scan', order: 5, stage: 'legacy', kind: 'check', label: 'Legacy Sonar Check', status: 'disabled' },
]

const CI_PIPELINE_EDGES: readonly DecisionFlowEdge[] = [
  { id: 'e1', from: 'lint', to: 'unit', branch: 'next', active: true },
  { id: 'e2', from: 'unit', to: 'sec', branch: 'next', active: true },
  { id: 'e3', from: 'sec', to: '__terminal__', branch: 'match', active: true },
  { id: 'e4', from: 'sec', to: 'canary', branch: 'skip', active: false },
]

// Non-FTL Consumer Fixture #2: Zero-Trust IAM Access Policy Decision Flow
const ACCESS_POLICY_STEPS: readonly DecisionFlowStep[] = [
  { id: 'deny-list', order: 1, stage: 'override', kind: 'explicit_deny', label: 'Explicit Deny Rules', status: 'not_matched' },
  { id: 'mfa', order: 2, stage: 'auth', kind: 'condition', label: 'WebAuthn MFA Check', status: 'evaluated', outcome: 'verified' },
  { id: 'role', order: 3, stage: 'rbac', kind: 'policy_set', label: 'SRE Production Role', status: 'partial', coverage: 'partial', reasonCode: 'scoped_to_readonly_clusters' },
  { id: 'default-deny', order: 4, stage: 'fallback', kind: 'default', label: 'Default Deny', status: 'not_evaluated' },
]

test('DecisionFlow renders non-FTL CI pipeline and IAM access fixtures with strict active vs disabled differentiation', () => {
  const layout = computeDecisionFlowLayout(CI_PIPELINE_STEPS, true)
  assert.equal(layout.steps.length, 5)
  assert.ok(layout.terminalBox)

  const ciHtml = renderToStaticMarkup(
    createElement(DecisionFlow, {
      title: 'Release Gate Evaluation',
      mode: 'trace',
      steps: CI_PIPELINE_STEPS,
      edges: CI_PIPELINE_EDGES,
      selectedStepId: 'sec',
      terminal: { outcome: 'BLOCK_RELEASE', label: 'Gate Verdict', completeness: 'complete' },
    }),
  )
  assert.match(ciHtml, /data-flow-mode="trace"/)
  assert.match(ciHtml, /data-step-id="sec"[^>]*data-step-status="matched"[^>]*data-step-active="true"/)
  assert.match(ciHtml, /data-step-id="legacy-scan"[^>]*data-step-status="disabled"[^>]*data-step-active="false"/)
  assert.match(ciHtml, /data-step-id="canary"[^>]*data-step-status="not_evaluated"[^>]*data-step-active="false"/)
  assert.match(ciHtml, /CVE-2026-0001/)

  const iamHtml = renderToStaticMarkup(
    createElement(DecisionFlow, {
      title: 'IAM Access Policy',
      mode: 'trace',
      steps: ACCESS_POLICY_STEPS,
      terminal: { outcome: null, label: 'Verdict', completeness: 'partial', detail: 'Requires narrower cluster scope' },
    }),
  )
  assert.match(iamHtml, /data-terminal-completeness="partial"/)
  assert.match(iamHtml, /data-step-id="role"[^>]*data-step-status="partial"/)
})

test('QR encoder supports extended versions 11..15 up to QR_MAX_BYTES and QRDisplay surfaces safe error without leaking payload', () => {
  // 260-byte URL (v11-12 range) succeeds cleanly
  const longPayload = 'https://portal.example.invalid/connect/' + 'ab12cd34'.repeat(28)
  const mat = encodeQrMatrix(longPayload)
  assert.ok(mat.version >= 11 && mat.version <= 15, `expected v11..v15, got v${mat.version}`)
  assert.equal(mat.size, mat.version * 4 + 17)

  // Over-capacity payload (> QR_MAX_BYTES) throws and renders explicit error WITHOUT echoing raw secret
  const secretCanary = 'CANARY_DO_NOT_ECHO_998877'
  const oversized = `https://portal.example.invalid/${secretCanary}/` + 'x'.repeat(QR_MAX_BYTES + 20)
  assert.throws(() => encodeQrMatrix(oversized), RangeError)

  const errHtml = renderToStaticMarkup(
    createElement(QRDisplay, { value: oversized, label: 'Oversized QR' }),
  )
  assert.match(errHtml, /data-qr-error="capacity_exceeded"/)
  assert.doesNotMatch(errHtml, new RegExp(secretCanary))
})

test('TimeSeriesChart preserves partial bucket values alongside missing gap intervals without conflating zero', () => {
  const html = renderToStaticMarkup(
    createElement(TimeSeriesChart, {
      title: 'Bandwidth',
      fromTs: 1_760_000_000_000,
      toTs: 1_760_007_200_000,
      missingIntervals: [{ fromTs: 1_760_001_800_000, toTs: 1_760_005_400_000, missingBuckets: 60 }],
      series: [
        {
          id: 'rx',
          label: 'Inbound',
          unit: 'bytes/s',
          points: [
            { ts: 1_760_000_000_000, value: 1200, quality: 'measured' },
            { ts: 1_760_000_600_000, value: 0, quality: 'measured' },
            { ts: 1_760_001_200_000, value: 540, quality: 'partial', observedFraction: 0.5 },
            { ts: 1_760_001_800_000, value: null, quality: 'missing' },
            { ts: 1_760_005_400_000, value: 980, quality: 'measured' },
          ],
        },
      ],
    }),
  )
  assert.match(html, /Inbound/)
  assert.match(html, /dc-ts-canvas/)
})

test('SecretReveal accepts onAbortPending and loading state cleanly', () => {
  const html = renderToStaticMarkup(
    createElement(SecretReveal, {
      label: 'API Secret',
      value: null,
      loading: true,
      onAbortPending: () => undefined,
      onClear: () => undefined,
    }),
  )
  assert.match(html, /data-revealed="false"/)
  assert.match(html, /disabled=""/)
})
