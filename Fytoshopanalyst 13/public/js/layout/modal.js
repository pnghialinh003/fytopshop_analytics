/**
 * Mở / đóng cửa sổ nổi dùng chung.
 */

export function openModal(innerHtml) {
  const root = document.getElementById('modal-root');
  root.innerHTML = innerHtml;
  root.classList.remove('hidden');
  root.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal));
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.innerHTML = '';
}
