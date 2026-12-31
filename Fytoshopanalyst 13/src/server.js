/**
 * ĐIỂM KHỞI ĐỘNG của máy chủ: ghép các phần lại với nhau. Nội dung từng phần nằm trong src/routes.
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const storage = require('./storage');
const accessControl = require('./middleware/accessControl');
const startAutoSync = require('./jobs/autoSync');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '15mb', verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
app.set('trust proxy', 1);

// Phần ai cũng vào được: đăng nhập và các file giao diện
app.use(require('./routes/login'));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Từ đây trở xuống phải qua kiểm tra quyền
app.use(accessControl);
app.use(require('./routes/connections'));
app.use(require('./routes/users'));
app.use(require('./routes/dashboard'));
app.use(require('./routes/sync'));
app.use(require('./routes/hourlyAds'));
app.use(require('./routes/records'));
app.use(require('./routes/webhooks'));
app.use(require('./routes/exports'));

startAutoSync();

app.listen(PORT, () => {
  const mode = storage.isUsingSupabase()
    ? 'Supabase PostgreSQL (Cloud)'
    : 'Local JSON (data/db.json - điền SUPABASE_URL vào .env để bật Cloud)';
  console.log(`Fyto Ecom đang chạy tại: http://localhost:${PORT}`);
  console.log(`[Database] ${mode}`);
});
