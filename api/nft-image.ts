import axios from 'axios';

export default async function handler(req, res) {
  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    // 1. Запрашиваем страницу с ?embed=1
    const targetUrl = url.includes('?') ? `${url}&embed=1` : `${url}?embed=1`;
    
    const { data: html } = await axios.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      responseType: 'text',
    });

    // 2. Ищем картинку
    const match = html.match(/<meta property="og:image" content="([^"]+)"/);
    
    if (!match || !match[1]) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const imageUrl = match[1];

    // 3. Скачиваем картинку
    const imageResponse = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://t.me/',
      },
    });

    // 4. Отдаем картинку
    res.setHeader('Content-Type', imageResponse.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(imageResponse.data);

  } catch (error) {
    console.error('Ошибка прокси:', error.message);
    return res.status(500).json({ error: 'Failed to fetch image' });
  }
}
