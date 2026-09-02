/**
 * A duty held at another unit, spelled out on both rosters: a glyph alone
 * carries no meaning on touch, where there is no hover title to read.
 */
export default function CrossUnitTag({ unitName }: { unitName: string }) {
  return (
    <span
      className="ml-1.5 whitespace-nowrap text-xs text-symbol"
      title={`Cross-unit at ${unitName}`}
    >
      cross-unit
    </span>
  )
}
