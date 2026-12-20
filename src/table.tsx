import { ArrowDown, ArrowUp, Check, Copy, Eye, EyeOff, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export interface DataTableColumn<T> {
  id: string
  header: string
  render: (row: T) => ReactNode
  sortValue?: (row: T) => string | number | null | undefined
  align?: 'left' | 'right'
  width?: string
}

export interface DataTableFilterOption {
  value: string
  label: string
}

export interface DataTableProps<T> {
  rows: readonly T[]
  columns: readonly DataTableColumn<T>[]
  getRowId: (row: T) => string
  searchPlaceholder?: string
  searchAccessor?: (row: T) => string
  filterLabel?: string
  allFilterLabel?: string
  prevLabel?: string
  nextLabel?: string
  filterOptions?: readonly DataTableFilterOption[]
  filterAccessor?: (row: T) => string
  pageSize?: number
  density?: 'comfortable' | 'compact' | 'dense'
  selectable?: boolean
  selectedIds?: ReadonlySet<string>
  onSelectionChange?: (next: Set<string>) => void
  onRowClick?: (row: T) => void
  emptyTitle?: string
  emptyDescription?: string
  noResultsTitle?: string
  noResultsDescription?: string
  toolbarExtra?: ReactNode
  caption?: string
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  searchPlaceholder = 'Search…',
  searchAccessor,
  filterLabel,
  allFilterLabel = 'All',
  prevLabel = 'Prev',
  nextLabel = 'Next',
  filterOptions,
  filterAccessor,
  pageSize = 25,
  density = 'comfortable',
  selectable = false,
  selectedIds,
  onSelectionChange,
  onRowClick,
  emptyTitle = 'No items',
  emptyDescription,
  noResultsTitle = 'No matching results',
  noResultsDescription,
  toolbarExtra,
  caption,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [filterVal, setFilterVal] = useState('__all__')
  const [sortCol, setSortCol] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (filterVal !== '__all__' && filterAccessor && filterAccessor(row) !== filterVal) {
        return false
      }
      if (q && searchAccessor) {
        return searchAccessor(row).toLowerCase().includes(q)
      }
      return true
    })
  }, [rows, query, filterVal, filterAccessor, searchAccessor])

  const sorted = useMemo(() => {
    if (!sortCol) return filtered
    const col = columns.find((c) => c.id === sortCol)
    if (!col?.sortValue) return filtered
    const accessor = col.sortValue
    return [...filtered].sort((a, b) => {
      const av = accessor(a)
      const bv = accessor(b)
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv))
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [filtered, sortCol, sortDir, columns])

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const visible = useMemo(
    () => sorted.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [sorted, safePage, pageSize],
  )

  const toggleSort = (id: string) => {
    if (sortCol !== id) {
      setSortCol(id)
      setSortDir('asc')
    } else if (sortDir === 'asc') {
      setSortDir('desc')
    } else {
      setSortCol(null)
    }
    setPage(0)
  }

  const allPageSelected = selectable && visible.length > 0 && visible.every((r) => selectedIds?.has(getRowId(r)))

  const toggleAllPage = () => {
    if (!onSelectionChange) return
    const next = new Set(selectedIds ?? [])
    if (allPageSelected) {
      for (const r of visible) next.delete(getRowId(r))
    } else {
      for (const r of visible) next.add(getRowId(r))
    }
    onSelectionChange(next)
  }

  const toggleOne = (id: string) => {
    if (!onSelectionChange) return
    const next = new Set(selectedIds ?? [])
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onSelectionChange(next)
  }

  return (
    <div className={['dc-table-container', `dc-table-${density}`].join(' ')}>
      {(searchAccessor || (filterOptions && filterOptions.length > 0) || toolbarExtra) && (
        <div className="dc-table-toolbar">
          {searchAccessor && (
            <label className="dc-table-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                className="dc-input"
                value={query}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                onChange={(e) => { setQuery(e.target.value); setPage(0) }}
              />
            </label>
          )}
          {filterOptions && filterOptions.length > 0 && filterAccessor && (
            <label className="dc-table-filter">
              {filterLabel && <span>{filterLabel}</span>}
              <select
                className="dc-input"
                value={filterVal}
                aria-label={filterLabel ?? 'Filter'}
                onChange={(e) => { setFilterVal(e.target.value); setPage(0) }}
              >
                <option value="__all__">{allFilterLabel}</option>
                {filterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
          )}
          {toolbarExtra && <div className="dc-table-toolbar-extra">{toolbarExtra}</div>}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : sorted.length === 0 ? (
        <EmptyState title={noResultsTitle} description={noResultsDescription} />
      ) : (
        <div className="dc-table-scroll">
          <table className="dc-data-table">
            {caption && <caption className="dc-sr-only">{caption}</caption>}
            <thead>
              <tr>
                {selectable && (
                  <th className="dc-table-select-col">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      aria-label="Select visible rows"
                      onChange={toggleAllPage}
                    />
                  </th>
                )}
                {columns.map((col) => {
                  const isSorted = sortCol === col.id
                  return (
                    <th
                      key={col.id}
                      style={col.width ? { width: col.width } : undefined}
                      className={col.align === 'right' ? 'dc-align-right' : undefined}
                      aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      {col.sortValue ? (
                        <button
                          type="button"
                          className="dc-table-sort-btn"
                          onClick={() => toggleSort(col.id)}
                        >
                          <span>{col.header}</span>
                          {isSorted && (sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const id = getRowId(row)
                const isSelected = Boolean(selectedIds?.has(id))
                return (
                  <tr
                    key={id}
                    className={[isSelected ? 'dc-row-selected' : '', onRowClick ? 'dc-row-clickable' : ''].filter(Boolean).join(' ')}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {selectable && (
                      <td className="dc-table-select-col" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          aria-label={`Select row ${id}`}
                          onChange={() => toggleOne(id)}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.id} className={col.align === 'right' ? 'dc-align-right' : undefined}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <div className="dc-table-pagination">
          <span className="dc-muted">
            {safePage * pageSize + 1}–{Math.min((safePage + 1) * pageSize, sorted.length)} / {sorted.length}
          </span>
          <div className="dc-table-pagination-btns">
            <button
              type="button"
              className="dc-button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              {prevLabel}
            </button>
            <button
              type="button"
              className="dc-button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              {nextLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export interface MetricCardProps {
  label: string
  /** `null` or `undefined` represents missing/unobserved data — NEVER coerced to 0! */
  value: number | string | null | undefined
  unit?: string
  status?: SemanticStatus
  statusLabel?: string
  source?: string
  observedAt?: string
  missingLabel?: string
  detail?: ReactNode
  sparkline?: ReactNode
  className?: string
}

export function MetricCard({
  label,
  value,
  unit,
  status,
  statusLabel,
  source,
  observedAt,
  missingLabel = '—',
  detail,
  sparkline,
  className,
}: MetricCardProps) {
  const isMissing = value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))
  return (
    <section
      className={['dc-metric-card', isMissing ? 'dc-metric-missing' : '', className ?? ''].filter(Boolean).join(' ')}
      data-missing={isMissing ? 'true' : 'false'}
    >
      <div className="dc-metric-header">
        <span className="dc-metric-label">{label}</span>
        {status && statusLabel && <StatusBadge status={status} label={statusLabel} />}
      </div>
      <div className="dc-metric-value-row">
        <strong className="dc-metric-value">
          {isMissing ? missingLabel : String(value)}
        </strong>
        {!isMissing && unit && <span className="dc-metric-unit">{unit}</span>}
      </div>
      {sparkline && <div className="dc-metric-sparkline">{sparkline}</div>}
      {detail && <div className="dc-metric-detail">{detail}</div>}
      {(source || observedAt) && (
        <footer className="dc-metric-meta">
          {source && <span>{source}</span>}
          {observedAt && <time dateTime={observedAt}>{observedAt}</time>}
        </footer>
      )}
    </section>
  )
}

export interface KeyValueItem {
  key: string
  label: string
  value: ReactNode
}

export function KeyValueList({ items }: { items: readonly KeyValueItem[] }) {
  return (
    <dl className="dc-kv-list">
      {items.map((item) => (
        <div key={item.key} className="dc-kv-row">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DetailGrid({ children, columns = 2 }: { children: ReactNode; columns?: 1 | 2 | 3 }) {
  return <div className={['dc-detail-grid', `dc-detail-cols-${columns}`].join(' ')}>{children}</div>
}

export interface CopyFieldProps {
  label: string
  value: string
  masked?: boolean
  copyLabel?: string
  copiedLabel?: string
  revealLabel?: string
  hideLabel?: string
  /** Set true to forbid copy button on sensitive fields when policy disallows clipboard. */
  disableCopy?: boolean
}

export function CopyField({
  label,
  value,
  masked = false,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  revealLabel = 'Reveal',
  hideLabel = 'Hide',
  disableCopy = false,
}: CopyFieldProps) {
  const [copied, setCopied] = useState(false)
  const [revealed, setRevealed] = useState(!masked)

  const handleCopy = async () => {
    if (disableCopy || typeof navigator === 'undefined' || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch { /* clipboard unavailable */ }
  }

  return (
    <div className="dc-copy-field">
      <span className="dc-copy-label">{label}</span>
      <div className="dc-copy-row">
        <code className="dc-copy-value">{revealed ? value : '••••••••••••••••'}</code>
        {masked && (
          <button
            type="button"
            className="dc-icon-button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? hideLabel : revealLabel}
            title={revealed ? hideLabel : revealLabel}
          >
            {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
        {!disableCopy && (
          <button
            type="button"
            className="dc-button"
            onClick={() => { void handleCopy() }}
            aria-label={copied ? copiedLabel : copyLabel}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? copiedLabel : copyLabel}</span>
          </button>
        )}
      </div>
    </div>
  )
}
