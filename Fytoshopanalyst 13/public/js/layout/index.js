/**
 * APP — cửa vào của phần khung web: menu, chuyển trang, cửa sổ nổi.
 */
import { renderCurrentPage, navigateTo, syncTimeUI } from './navigation.js';
import { updateSidebarCounts } from './sidebar.js';
import { openModal, closeModal } from './modal.js';
import { renderShopSelectHtml } from './shopSelect.js';

export const App = {
  renderCurrentPage, navigateTo, syncTimeUI,
  updateSidebarCounts,
  openModal, closeModal,
  renderShopSelectHtml
};

window.OmniApp = App;
