/**
 * Lưu / đọc các mẫu báo cáo tự tạo.
 */

const TEMPLATE_KEY = 'fyto_custom_report_templates_v1';

export function loadSavedTemplates() {
  try {
    const parsed = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) { return []; }
}

export function saveTemplates(list) {
  try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(list)); } catch (_e) {}
}
