// Vercel Serverless Function: принимает заявку и отправляет письмо через Gmail (SMTP).
const nodemailer = require('nodemailer');

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  const b = typeof req.body === 'string' ? safeParse(req.body) : req.body || {};

  // Ловушка для ботов: настоящий гость это поле не заполняет.
  if (b.website) return res.status(200).json({ ok: true });

  const name = String(b.name || '').trim().slice(0, 60);
  const phone = String(b.phone || '').trim().slice(0, 20);
  const date = String(b.date || '').trim();
  const time = String(b.time || '').trim();
  const guests = Number(b.guests);
  const zone = ['Общий зал', 'Кабинка', 'Веранда'].includes(b.zone) ? b.zone : 'Общий зал';
  const comment = String(b.comment || '').trim().slice(0, 300);

  if (!name || !/^[\d\s+()\-]{6,20}$/.test(phone) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{2}:\d{2}$/.test(time) || !Number.isInteger(guests) || guests < 1 || guests > 100) {
    return res.status(400).json({ error: 'Проверьте поля формы: имя, телефон, дату, время и число гостей.' });
  }

  const { GMAIL_USER, GMAIL_APP_PASSWORD, RESERVE_TO } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    return res.status(500).json({ error: 'Приём заявок не настроен. Позвоните: +7 (902) 381-25-40.' });
  }

  const subject = `Бронь: ${date} ${time}, ${guests} чел., ${zone}`;
  const html = `
    <h2>Новая заявка на бронь</h2>
    <p><b>Имя:</b> ${esc(name)}<br>
    <b>Телефон:</b> <a href="tel:${esc(phone)}">${esc(phone)}</a><br>
    <b>Дата и время:</b> ${esc(date)} ${esc(time)}<br>
    <b>Гостей:</b> ${guests}<br>
    <b>Где сидеть:</b> ${esc(zone)}<br>
    <b>Комментарий:</b> ${esc(comment) || '—'}</p>`;

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
    });
    await transporter.sendMail({
      from: `"Сайт кафе Костёр" <${GMAIL_USER}>`,
      to: (RESERVE_TO || GMAIL_USER).split(',').map((x) => x.trim()).filter(Boolean),
      replyTo: undefined,
      subject,
      html,
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'Не удалось отправить заявку. Позвоните: +7 (902) 381-25-40.' });
  }
};

function safeParse(s) { try { return JSON.parse(s); } catch { return {}; } }
