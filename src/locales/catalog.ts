export function catalogLabels(entries: Record<string, readonly [string, string]>): Record<string, string> {
  return Object.fromEntries(Object.entries(entries).flatMap(([id, [title, description]]) =>
    [[id + '.title', title], [id + '.description', description]]))
}
