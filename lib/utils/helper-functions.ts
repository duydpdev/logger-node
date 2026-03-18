export function calcProcessingTime(startTime: number, endTime: number): string {
  return `${endTime - startTime}ms`;
}
