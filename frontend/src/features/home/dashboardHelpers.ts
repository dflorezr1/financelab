export function sparklineCoordinates(values: string[]): string | null {
  if (values.length < 2) {
    return null;
  }

  const amounts = values.map(Number);

  if (!amounts.every(Number.isFinite)) {
    return null;
  }

  const minimum = Math.min(...amounts);
  const maximum = Math.max(...amounts);
  const range = maximum - minimum || 1;

  return amounts
    .map((amount, index) => {
      const x = 2 + (index * 76) / (amounts.length - 1);
      const y = 24 - ((amount - minimum) / range) * 20;

      return `${x},${y}`;
    })
    .join(" ");
}
