/**
 * ĐIỂM BẮT ĐẦU của giao diện web. index.html chỉ gọi file này, file này gọi các phần còn lại.
 * Giữ nguyên thứ tự các dòng import: phần dưới dùng lại phần trên.
 */
import './config.js';
import './store/index.js';
import './importers/index.js';
import './pages/index.js';
import './layout/timeFilter.js';
import './layout/index.js';
import { init } from './layout/startup.js';

window.addEventListener('DOMContentLoaded', init);
