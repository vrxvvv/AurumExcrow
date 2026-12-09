import axios from 'axios';

export default async function handler(req, res) {
  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    // Скачиваем картинку по прямой ссылке
    const imageResponse = await axios.get(url, {
      responseType: 'arraybuffer',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://t.me/',
      },
    });

    // Отдаем картинку
    res.setHeader('Content-Type', imageResponse.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // Кеш на сутки
    return res.send(imageResponse.data);

  } catch (error) {
    console.error('Ошибка прокси картинки:', error.message);
    return res.status(500).json({ error: 'Failed to fetch image' });
  }
}
