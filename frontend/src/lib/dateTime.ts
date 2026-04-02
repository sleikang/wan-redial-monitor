function pad(value: string | undefined, fallback = "00") {
  return value?.padStart(2, "0") ?? fallback;
}

export function formatLocalTimestamp(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const formatter = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return [
    `${byType.year ?? "0000"}-${pad(byType.month)}-${pad(byType.day)}`,
    `${pad(byType.hour)}:${pad(byType.minute)}:${pad(byType.second)}.${(byType.fractionalSecond ?? "000").padEnd(3, "0")}`,
  ].join(" ");
}
