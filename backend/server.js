// backend/server.js
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const nodemailer = require('nodemailer');
const db = require('./db'); // pretpostavka: db.promise() iz mysql2
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// -------------------------------------------------
// Pomoćna konfiguracija radnog vremena (pohrana u JSON datoteku)
// -------------------------------------------------
const configPath = path.join(__dirname, 'config.json');

function loadConfig() {
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.radnoVrijeme &&
      typeof parsed.radnoVrijeme.start === 'string' &&
      typeof parsed.radnoVrijeme.end === 'string'
    ) {
      return parsed;
    }
  } catch (e) {
    // ignoriraj, koristit ćemo default
  }
  // default: 12:00 - 19:00
  return {
    radnoVrijeme: {
      start: '12:00',
      end: '19:00'
    }
  };
}

function saveConfig(config) {
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
}

// -------------------------------------------------
// 1) API: vraća SAMO potvrđene (potvrdjen) termine
// -------------------------------------------------
app.get('/termini', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
         id,
         ime,
         email,
         DATE_FORMAT(datum, '%Y-%m-%d') AS datum,
         TIME_FORMAT(vrijeme, '%H:%i') AS vrijeme,
         status
       FROM termini
       WHERE datum >= CURDATE() AND status = 'potvrdjen'
       ORDER BY datum, vrijeme`
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /termini error', err);
    res.status(500).json({ message: 'Greška pri dohvaćanju termina.' });
  }
});

// -------------------------------------------------
// 1a) API: dohvat i izmjena radnog vremena (admin)
// -------------------------------------------------
app.get('/radno-vrijeme', (req, res) => {
  const config = loadConfig();
  res.json(config.radnoVrijeme);
});

app.post('/radno-vrijeme', async (req, res) => {
  let { start, end } = req.body;

  if (!start || !end) {
    return res.status(400).json({ message: 'Nedostaju podaci za radno vrijeme.' });
  }

  // jednostavna validacija formata HH:MM
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timeRegex.test(start) || !timeRegex.test(end)) {
    return res.status(400).json({ message: 'Neispravan format vremena (koristi HH:MM).' });
  }

  // osiguraj da je start < end
  if (start >= end) {
    return res.status(400).json({ message: 'Početak mora biti prije završetka.' });
  }

  try {
    const current = loadConfig();
    current.radnoVrijeme = { start, end };
    saveConfig(current);
    res.json({ message: 'Radno vrijeme spremljeno.', radnoVrijeme: current.radnoVrijeme });
  } catch (err) {
    console.error('POST /radno-vrijeme error', err);
    res.status(500).json({ message: 'Greška pri spremanju radnog vremena.' });
  }
});

// -------------------------------------------------
// Nodemailer — podaci za prijavu čitaju se iz .env datoteke
// -------------------------------------------------
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD
  }
});

// -------------------------------------------------
// 2) Rezervacija: stavi zapis u pending_termini (ne u termini)
// -------------------------------------------------
app.post('/rezervacija', async (req, res) => {
  const { ime, email, datum, vrijeme } = req.body;
  if (!ime || !email || !datum || !vrijeme) {
    return res.status(400).json({ message: 'Nedostaju podaci.' });
  }

  try {
    // ako već postoji potvrđeni termin za taj slot -> odbijamo odmah
    const [already] = await db.query(
      `SELECT id FROM termini WHERE datum = ? AND vrijeme = ? AND status = 'potvrdjen'`,
      [datum, vrijeme]
    );
    if (already.length > 0) {
      return res.status(409).json({ message: 'Taj termin je već zauzet.' });
    }

    // generiraj kod i expiry (npr. 15 minuta)
    const kod = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min od sada

    // spremi u pending_termini (privremeno)
    await db.query(
      `INSERT INTO pending_termini (ime, email, datum, vrijeme, kod, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [ime, email, datum, vrijeme, kod, expiresAt]
    );

    // pošalji mail s kodom
    await transporter.sendMail({
      from: `"Frizerski salon" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'Potvrda termina šišanja',
      text: `Tvoj kod za potvrdu termina (${datum} u ${vrijeme}) je: ${kod}\nKod vrijedi 15 minuta.`
    });

    res.json({ message: 'Zahtjev poslan. Provjeri Gmail za kod.' });
  } catch (err) {
    console.error('POST /rezervacija error', err);
    res.status(500).json({ message: 'Greška na serveru.' });
  }
});

// -------------------------------------------------
// 3) Potvrda: provjeri kod u pending_termini, tek onda INSERT u termini
// -------------------------------------------------
app.post('/potvrdi', async (req, res) => {
  const { email, datum, vrijeme, kod } = req.body;
  if (!email || !datum || !vrijeme || !kod) {
    return res.send(`<html><body><h1>❌ Nedostaju podaci!</h1><a href="/">Nazad</a></body></html>`);
  }

  try {
    // 1) provjeri postoji li odgovarajući pending i da nije istekao
    const [pendingRows] = await db.query(
      `SELECT * FROM pending_termini 
       WHERE email = ? AND datum = ? AND vrijeme = ? AND kod = ? AND expires_at > NOW()`,
      [email, datum, vrijeme, kod]
    );

    if (pendingRows.length === 0) {
      // nije pronađen ili je istekao / pogrešan kod
      return res.send(`<html><body><h1>❌ Pogrešan kod ili istekla validnost.</h1><a href="/">Nazad</a></body></html>`);
    }

    const pending = pendingRows[0];

    // 2) ponovno provjeri da ne postoji confirmed termin (race condition safeguard)
    const [conf] = await db.query(
      `SELECT id FROM termini WHERE datum = ? AND vrijeme = ? AND status = 'potvrdjen'`,
      [datum, vrijeme]
    );
    if (conf.length > 0) {
      // netko je potvrdio prije tebe
      // ukloni pending ili ostavi — ja ću izbrisati taj pending jer je slot zauzet
      await db.query('DELETE FROM pending_termini WHERE id = ?', [pending.id]);
      return res.send(`<html><body><h1>❌ Nažalost, termin je upravo zauzet.</h1><a href="/">Nazad</a></body></html>`);
    }

    // 3) sve OK -> ubaci u glavnu tablicu termini sa statusom 'potvrdjen'
    await db.query(
      `INSERT INTO termini (ime, email, datum, vrijeme, kod, status)
       VALUES (?, ?, ?, ?, ?, 'potvrdjen')`,
      [pending.ime, pending.email, pending.datum, pending.vrijeme, pending.kod]
    );

    // 4) obriši pending
    await db.query('DELETE FROM pending_termini WHERE id = ?', [pending.id]);

    // 5) vrati korisniku success stranicu
    res.send(`
      <html>
        <body>
          <h1 style="color:green;">✅ Termin uspješno potvrđen!</h1>
          <a href="/">⬅ Povratak na početnu</a>
        </body>
      </html>
    `);

  } catch (err) {
    console.error('POST /potvrdi error', err);
    res.status(500).send('<h1>⚠ Greška na serveru.</h1>');
  }
});

// -------------------------------------------------
// 4) Čišćenje starih pending zapisa (automatski)
// -------------------------------------------------
// briše sve expired pending unose svake 10 minute
setInterval(async () => {
  try {
    await db.query('DELETE FROM pending_termini WHERE expires_at < NOW()');
  } catch (err) {
    console.error('Cleanup pending_termini error', err);
  }
}, 10 * 60 * 1000);

// -------------------------------------------------
// Staticki serviraj frontend (index.html, admin.html, ...)
// -------------------------------------------------
const frontendPath = path.join(__dirname, '../frontend');
app.use(express.static(frontendPath));

// eksplicitni root -> index.html (za slučaj da static middleware ne uhvati)
app.get('/', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// pokreni server
app.listen(3000, () => {
  console.log('Server radi na http://localhost:3000');
});
