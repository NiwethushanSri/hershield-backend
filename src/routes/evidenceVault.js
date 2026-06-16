const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db');
const auth = require('../middleware/auth');

const uploadDir = path.join(__dirname, '../../uploads/evidence');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = `${req.user.id}_${Date.now()}${path.extname(file.originalname)}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp3|m4a|wav|ogg|mp4|mov|avi|pdf|doc|docx/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()));
  },
});

const detectType = (filename) => {
  const ext = path.extname(filename).toLowerCase().slice(1);
  if (['jpg','jpeg','png','gif','webp'].includes(ext)) return 'photo';
  if (['mp3','m4a','wav','ogg'].includes(ext)) return 'audio';
  if (['mp4','mov','avi'].includes(ext)) return 'video';
  if (['pdf','doc','docx'].includes(ext)) return 'document';
  return 'screenshot';
};

// Get all evidence files
router.get('/', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, file_name, file_type, file_size, category, uploaded_at
       FROM evidence_files WHERE user_id=$1 ORDER BY uploaded_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upload file
router.post('/upload', auth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });
    const { category = 'General' } = req.body;
    const fileType = detectType(req.file.originalname);

    const result = await db.query(
      `INSERT INTO evidence_files (user_id, file_name, file_type, file_size, category, storage_path, encrypted)
       VALUES ($1,$2,$3,$4,$5,$6,TRUE) RETURNING id, file_name, file_type, file_size, category, uploaded_at`,
      [req.user.id, req.file.originalname, fileType, req.file.size, category, req.file.filename]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete file
router.delete('/:id', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT storage_path FROM evidence_files WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'File not found' });

    const filePath = path.join(uploadDir, result.rows[0].storage_path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await db.query('DELETE FROM evidence_files WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Download file
router.get('/download/:id', auth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT file_name, storage_path FROM evidence_files WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'File not found' });
    const filePath = path.join(uploadDir, result.rows[0].storage_path);
    res.download(filePath, result.rows[0].file_name);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
