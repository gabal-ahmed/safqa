/** Stable category ids shared with backend validation and seed data. */
export const fallbackCategories = [
  'Electronics',
  'Photography',
  'Home & Decor',
  'Watches',
  'Test',
  'Other',
]

/** Display labels for the stable category ids shared with the backend seed data. */
const labels: Record<string, string> = {
  Electronics: 'إلكترونيات',
  Photography: 'تصوير',
  'Home & Decor': 'المنزل والديكور',
  Watches: 'ساعات',
  Test: 'اختبار',
  Other: 'أخرى',
}

export function categoryLabel(category: string): string {
  return labels[category] ?? category
}
