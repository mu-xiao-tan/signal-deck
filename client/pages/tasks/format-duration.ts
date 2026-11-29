/** 状态旁显示实际经过时间，不把未结束的记录当作零耗时。 */
export function formatDuration(ms: number | null, locale: string): string {
  if (ms === null) return '—';
  const unit =
    ms < 1000
      ? 'millisecond'
      : ms < 60_000
        ? 'second'
        : ms < 3_600_000
          ? 'minute'
          : 'hour';
  const scale = {
    millisecond: 1,
    second: 1000,
    minute: 60_000,
    hour: 3_600_000,
  }[unit];
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    maximumFractionDigits: 2,
  }).format(ms / scale);
}
