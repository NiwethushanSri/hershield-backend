const router = require('express').Router();
const db = require('../db');
const auth = require('../middleware/auth');

// Response knowledge base
const RESPONSES = {
  following: {
    text: "I'm here with you. If someone is following you, here's what to do RIGHT NOW:",
    actions: ['Walk toward a busy, lit area — shop, restaurant, or public building', 'Call someone from your trusted circle and stay on the line', 'Do NOT go home directly', 'If the threat is immediate, call Police: 118'],
    resources: ['Police: 118', 'Emergency: 119'],
  },
  unsafe: {
    text: "Your safety matters. Let me help you right now.",
    actions: ['Share your live location with your Trusted Circle now', 'Move to a well-lit area with other people', 'Keep your phone visible and charged', 'Trust your instincts — if something feels wrong, act on it'],
    resources: ['Police: 118', 'Emergency: 119'],
  },
  threatening: {
    text: "Domestic threats are serious and you deserve protection.",
    actions: ['If in immediate danger, call Police: 118 now', 'Document threats with screenshots and written notes', 'Contact a women\'s shelter or NGO for support', 'You can file a Protection Order at the nearest Magistrate Court'],
    resources: ['Women in Need (WIN): 011 2667195', 'Police Women\'s Desk: 118', 'Legal Aid: 011 2433618'],
  },
  blackmail: {
    text: "You are not alone and this is NOT your fault.",
    actions: ['Do NOT pay — it escalates', 'Screenshot all evidence and save to your Evidence Vault', 'Report to Cyber Crimes Division: 011 2326978', 'Block the person on all platforms'],
    resources: ['Cyber Crimes Division: 011 2326978', 'Legal Aid Commission: 011 2433618'],
  },
  legal: {
    text: "I can connect you with legal support. Here are your options in Sri Lanka:",
    actions: ['Legal Aid Commission provides free legal help for women', 'Women\'s NGOs can guide you through the process', 'You can file a complaint at any police station', 'Protection Orders can be filed at Magistrate Court'],
    resources: ['Legal Aid: 011 2433618', 'Women in Need: 011 2667195'],
  },
  harassment: {
    text: "Harassment is a crime. Here's what you can do:",
    actions: ['Document the incident — time, place, description', 'Report to nearest police station or Women\'s Desk', 'Save messages, photos, or recordings as evidence', 'Report anonymously via the Community Map in this app'],
    resources: ['Police: 118', 'Women\'s Bureau: 011 2186050'],
  },
  mental: {
    text: "Your feelings are completely valid. I'm here for you.",
    actions: ['Take a deep breath — try the breathing exercise in the Mental Health tab', 'Talk to someone you trust right now', 'If you\'re in crisis, call the helpline: 1926', 'Remember: it\'s okay to ask for help'],
    resources: ['Crisis Line: 1926', 'Mithuru Mithuro: 1938'],
  },
  default: {
    text: "I'm here to help you stay safe. Can you tell me more about your situation?",
    actions: ['If this is an emergency, use the SOS button immediately', 'Share your location with your Trusted Circle', 'Remember: your safety is always the priority'],
    resources: ['Emergency: 119', 'Police: 118'],
  },
};

function getResponseKey(text) {
  const l = text.toLowerCase();
  if (/follow|stalk/.test(l)) return 'following';
  if (/unsafe|scared|afraid|danger/.test(l)) return 'unsafe';
  if (/husband|partner|boyfriend|threaten|domestic|abuse|hit|beat/.test(l)) return 'threatening';
  if (/blackmail|sextortion|revenge|intimate|nude|photo/.test(l)) return 'blackmail';
  if (/legal|lawyer|court|rights|police report/.test(l)) return 'legal';
  if (/harass|grope|touch|assault|molest/.test(l)) return 'harassment';
  if (/sad|depress|anxious|suicid|hurt myself|hopeless|cry/.test(l)) return 'mental';
  return 'default';
}

// Get chat history
router.get('/history', auth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, role, content, sent_at FROM chat_messages
       WHERE user_id=$1 ORDER BY sent_at ASC LIMIT 100`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send message & get AI response
router.post('/message', auth, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Message content required' });

    // Save user message
    await db.query(
      `INSERT INTO chat_messages (user_id, role, content) VALUES ($1,'user',$2)`,
      [req.user.id, content]
    );

    // Generate AI response
    const key = getResponseKey(content);
    const response = RESPONSES[key];
    const aiContent = JSON.stringify(response);

    // Save AI response
    const saved = await db.query(
      `INSERT INTO chat_messages (user_id, role, content) VALUES ($1,'ai',$2) RETURNING id, sent_at`,
      [req.user.id, aiContent]
    );

    res.json({
      id: saved.rows[0].id,
      role: 'ai',
      ...response,
      sent_at: saved.rows[0].sent_at,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Clear chat history
router.delete('/history', auth, async (req, res) => {
  try {
    await db.query('DELETE FROM chat_messages WHERE user_id=$1', [req.user.id]);
    res.json({ cleared: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
