const router = require('express').Router();
const db = require('../db');

// Get safe route recommendation
// In production: integrate with Google Maps / OpenRouteService API
// Here: returns mock route data enriched with community incident data
router.post('/recommend', async (req, res) => {
  try {
    const { origin_lat, origin_lng, dest_lat, dest_lng } = req.body;
    if (!origin_lat || !origin_lng || !dest_lat || !dest_lng) {
      return res.status(400).json({ error: 'Origin and destination coordinates required' });
    }

    // Get incident counts along potential route corridor
    const incidentResult = await db.query(
      `SELECT COUNT(*) as count, type FROM incident_reports
       WHERE latitude BETWEEN LEAST($1,$3)-0.05 AND GREATEST($1,$3)+0.05
         AND longitude BETWEEN LEAST($2,$4)-0.05 AND GREATEST($2,$4)+0.05
         AND reported_at > NOW() - INTERVAL '30 days'
       GROUP BY type`,
      [origin_lat, origin_lng, dest_lat, dest_lng]
    );

    const incidents = incidentResult.rows;
    const totalIncidents = incidents.reduce((s, r) => s + parseInt(r.count), 0);

    const safetyRating = totalIncidents === 0 ? 'high' : totalIncidents <= 3 ? 'medium' : 'low';

    res.json({
      origin: { lat: parseFloat(origin_lat), lng: parseFloat(origin_lng) },
      destination: { lat: parseFloat(dest_lat), lng: parseFloat(dest_lng) },
      routes: [
        {
          type: 'safest',
          label: 'Safest Route',
          description: 'Via well-lit roads and crowded areas',
          estimated_time: '18 min',
          safety_rating: safetyRating,
          incidents_nearby: totalIncidents,
          tips: [
            'Stay on main roads',
            'Pass by Colombo Fort Police Station',
            'Well-lit street throughout',
          ],
          waypoints: [
            { lat: parseFloat(origin_lat), lng: parseFloat(origin_lng) },
            { lat: (parseFloat(origin_lat) + parseFloat(dest_lat)) / 2, lng: parseFloat(origin_lng) },
            { lat: parseFloat(dest_lat), lng: parseFloat(dest_lng) },
          ],
        },
        {
          type: 'fastest',
          label: 'Fastest Route',
          description: 'Shortest path — may pass less-populated streets',
          estimated_time: '12 min',
          safety_rating: totalIncidents > 5 ? 'low' : 'medium',
          incidents_nearby: totalIncidents,
          tips: ['Shorter but less monitored', 'Use caution after dark'],
          waypoints: [
            { lat: parseFloat(origin_lat), lng: parseFloat(origin_lng) },
            { lat: parseFloat(dest_lat), lng: parseFloat(dest_lng) },
          ],
        },
      ],
      area_incidents: incidents,
      recommendation: safetyRating === 'high'
        ? 'Area appears safe. Travel recommended.'
        : safetyRating === 'medium'
        ? 'Some incidents reported nearby. Stay on main roads.'
        : 'Multiple incidents reported. Consider travelling with someone or using trusted transport.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get safety score for current location
router.get('/safety-score', async (req, res) => {
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng) return res.status(400).json({ error: 'lat and lng required' });

    const hour = new Date().getHours();
    const isNight = hour >= 20 || hour < 6;

    const result = await db.query(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN severity='high' THEN 3 WHEN severity='medium' THEN 2 ELSE 1 END) as weighted
       FROM incident_reports
       WHERE (6371 * acos(
           cos(radians($1)) * cos(radians(latitude)) *
           cos(radians(longitude) - radians($2)) +
           sin(radians($1)) * sin(radians(latitude))
         )) < 1
         AND reported_at > NOW() - INTERVAL '30 days'`,
      [lat, lng]
    );

    const weighted = parseInt(result.rows[0].weighted) || 0;
    let score = Math.max(10, 100 - weighted * 5 - (isNight ? 15 : 0));

    const level = score >= 75 ? 'safe' : score >= 50 ? 'caution' : 'danger';

    res.json({
      score,
      level,
      is_night: isNight,
      incidents_nearby: parseInt(result.rows[0].total),
      factors: [
        { label: 'Incident reports (30 days)', value: result.rows[0].total, impact: 'negative' },
        { label: 'Time of day', value: isNight ? 'Night (risk elevated)' : 'Daytime', impact: isNight ? 'negative' : 'positive' },
      ],
      recommendations: level === 'safe'
        ? ['Area is relatively safe', 'Still share your location with trusted contacts']
        : level === 'caution'
        ? ['Stay alert', 'Share live location', 'Avoid isolated areas']
        : ['High risk area', 'Avoid travelling alone', 'Activate trusted circle tracking', 'Keep SOS ready'],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
