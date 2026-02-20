import express from 'express';
import db from '../db';

const router = express.Router();

router.get('/chats', (req: any, res) => {
  const userId = req.user.id;

  db.all('SELECT * FROM chats WHERE user_id = ? ORDER BY created_at DESC', [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.post('/chats', (req: any, res) => {
  const { title } = req.body;
  const userId = req.user.id;

  db.run('INSERT INTO chats (user_id, title) VALUES (?, ?)', [userId, title], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, title });
  });
});

router.get('/chats/:chatId/messages', (req, res) => {
  const { chatId } = req.params;

  db.all('SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC', [chatId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.post('/chats/:chatId/messages', (req, res) => {
  const { chatId } = req.params;
  const { role, content, type, imageUrl } = req.body;

  db.run('INSERT INTO messages (chat_id, role, content, type, imageUrl) VALUES (?, ?, ?, ?, ?)', [chatId, role, content, type, imageUrl], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, role, content, type, imageUrl });
  });
});

export default router;
