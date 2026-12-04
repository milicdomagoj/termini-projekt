// Dohvat radnog vremena i termina za admin panel

// Escapira HTML znakove kako podaci koje je unio korisnik (ime, email)
// ne bi bili izvršeni kao HTML/JavaScript u admin panelu (zaštita od XSS-a).
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function loadWorkingHours() {
  try {
    const res = await fetch('http://localhost:3000/radno-vrijeme');
    if (!res.ok) throw new Error();
    const data = await res.json();
    const startInput = document.getElementById('startTime');
    const endInput = document.getElementById('endTime');
    if (startInput && endInput) {
      startInput.value = data.start || '12:00';
      endInput.value = data.end || '19:00';
    }
  } catch {
    // ako ne uspije, ostavi default vrijednosti
  }
}

async function saveWorkingHours(e) {
  e.preventDefault();
  const msg = document.getElementById('workingHoursMessage');
  const startInput = document.getElementById('startTime');
  const endInput = document.getElementById('endTime');
  if (!startInput || !endInput) return;

  const start = startInput.value;
  const end = endInput.value;

  msg.textContent = '';
  try {
    const res = await fetch('http://localhost:3000/radno-vrijeme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start, end })
    });

    const data = await res.json();
    if (!res.ok) {
      msg.style.color = 'red';
      msg.textContent = data.message || 'Greška pri spremanju.';
      return;
    }

    msg.style.color = 'green';
    msg.textContent = data.message || 'Radno vrijeme spremljeno.';
  } catch {
    msg.style.color = 'red';
    msg.textContent = 'Greška pri spremanju radnog vremena.';
  }
}

async function loadTermini() {
  const container = document.getElementById('termini-list');
  if (!container) return;
  container.innerHTML = 'Učitavam termine...';

  try {
    const res = await fetch('http://localhost:3000/termini');
    if (!res.ok) throw new Error();
    const termini = await res.json();

    if (!termini.length) {
      container.innerHTML = '<p>Nema potvrđenih nadolazećih termina.</p>';
      return;
    }

    // grupiranje po datumu
    const byDate = {};
    termini.forEach(t => {
      if (!byDate[t.datum]) byDate[t.datum] = [];
      byDate[t.datum].push(t);
    });

    let html = '';
    Object.keys(byDate).forEach(datum => {
      html += `<h3 style="margin-top:15px;">${escapeHtml(datum)}</h3>`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:10px;">
        <thead>
          <tr>
            <th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">Vrijeme</th>
            <th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">Ime i prezime</th>
            <th style="text-align:left;padding:6px;border-bottom:1px solid #eee;">Email</th>
          </tr>
        </thead>
        <tbody>`;

      byDate[datum].forEach(t => {
        html += `<tr>
          <td style="padding:6px;border-bottom:1px solid #f3f3f3;">${escapeHtml(t.vrijeme)}</td>
          <td style="padding:6px;border-bottom:1px solid #f3f3f3;">${escapeHtml(t.ime)}</td>
          <td style="padding:6px;border-bottom:1px solid #f3f3f3;">${escapeHtml(t.email)}</td>
        </tr>`;
      });

      html += '</tbody></table>';
    });

    container.innerHTML = html;
  } catch {
    container.innerHTML = '<p style="color:red;">Greška pri učitavanju termina.</p>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('radno-vrijeme-form');
  if (form) {
    form.addEventListener('submit', saveWorkingHours);
  }
  loadWorkingHours();
  loadTermini();
});

