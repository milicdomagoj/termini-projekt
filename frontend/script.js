// --------- POMOĆNE ---------
let pocetnoVrijeme = "12:00";
let zavrsnoVrijeme = "19:00";

function generirajSlotove() {
  const slotovi = [];

  const [startSat, startMin] = pocetnoVrijeme.split(":").map(Number);
  const [endSat, endMin] = zavrsnoVrijeme.split(":").map(Number);

  let sat = startSat;
  let minuta = startMin;

  // generiramo slotove od start do end, trajanje 45 min
  while (sat < endSat || (sat === endSat && minuta <= endMin)) {
    const vrijeme = `${String(sat).padStart(2, "0")}:${String(minuta).padStart(2, "0")}`;
    slotovi.push(vrijeme);
    minuta += 45;
    if (minuta >= 60) {
      sat++;
      minuta -= 60;
    }
  }
  return slotovi;
}

// globalno spremamo zauzete slotove i trenutno odabran slot
let zauzetiSlotovi = new Set();
let trenutnoOdabranSlot = null;
// kontrola da se zahtjev šalje samo kada je stvarno kliknut "Nastavi"
window.pokreniSlanjeRezervacije = false;

// generira i prikaže samo slotove za konkretan datum
window.postaviTermineZaDatum = function (datum) {
  const kalendar = document.getElementById("kalendar");
  if (!kalendar) return;

  kalendar.innerHTML = "";

  const slotovi = generirajSlotove();
  slotovi.forEach((vrijeme) => {
    const key = `${datum} ${vrijeme}`;
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "slot";
    slot.innerText = vrijeme;

    if (zauzetiSlotovi.has(key)) {
      slot.disabled = true;
      slot.classList.add("zauzet");
    } else {
      slot.classList.add("slobodan");
      slot.addEventListener("click", () => {
        if (slot.disabled) return;
        if (trenutnoOdabranSlot) trenutnoOdabranSlot.classList.remove("odabran");
        slot.classList.add("odabran");
        trenutnoOdabranSlot = slot;

        const terminInput = document.getElementById("termin");
        const vrijemeInput = document.getElementById("vrijeme");
        if (terminInput && vrijemeInput) {
          terminInput.value = datum;
          vrijemeInput.value = vrijeme;
        }
      });
    }

    kalendar.appendChild(slot);
  });

  kalendar.classList.add("active");
};

// --------- KALENDAR ---------
async function prikaziKalendar() {
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = "flex";

  const kalendar = document.getElementById("kalendar");
  if (!kalendar) {
    if (loading) loading.style.display = "none";
    return;
  }

  try {
    const [terminiResponse, radnoResponse] = await Promise.all([
      fetch("http://localhost:3000/termini"),
      fetch("http://localhost:3000/radno-vrijeme")
    ]);

    const termini = await terminiResponse.json();
    const radno = await radnoResponse.json();

    // Set svih zauzetih slotova (potvrdjen i cekanje)
    zauzetiSlotovi = new Set(
      termini
        .filter((t) => t.status === "potvrdjen" || t.status === "cekanje")
        .map((t) => `${t.datum} ${t.vrijeme}`)
    );

    if (radno && radno.start && radno.end) {
      pocetnoVrijeme = radno.start;
      zavrsnoVrijeme = radno.end;
    }
  } catch (e) {
    console.error("Greška pri učitavanju podataka za kalendar", e);
  } finally {
    if (loading) loading.style.display = "none";
  }
}

prikaziKalendar();

// --------- REZERVACIJA ---------
const rezervacijaForma = document.querySelector("form[action='potvrda.html']");
if (rezervacijaForma) {
  rezervacijaForma.addEventListener("submit", async function (e) {
    // ako submit nije došao preko gumba "Nastavi", ne radimo ništa
    if (!window.pokreniSlanjeRezervacije) {
      e.preventDefault();
      return;
    }

    e.preventDefault();

    const submitBtn = rezervacijaForma.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Šaljem...";
    }

    const ime = document.getElementById("ime").value.trim();
    const email = document.getElementById("email").value.trim();
    const datum = document.getElementById("termin").value;
    const vrijeme = document.getElementById("vrijeme").value;

    if (!datum || !vrijeme) {
      alert("Molimo odaberite termin iz kalendara.");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Pošalji zahtjev";
      }
      return;
    }

    try {
      const response = await fetch("http://localhost:3000/rezervacija", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ime, email, datum, vrijeme })
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Greška pri slanju zahtjeva.");
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Pošalji zahtjev";
        }
        return;
      }

      // uspjeh -> idi na potvrdu
    window.location.href =
  `potvrda.html?ime=${encodeURIComponent(ime)}&email=${encodeURIComponent(email)}&datum=${encodeURIComponent(datum)}&vrijeme=${encodeURIComponent(vrijeme)}`;

    } catch (err) {
      console.error(err);
      alert("Greška pri slanju zahtjeva.");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Pošalji zahtjev";
      }
    } finally {
      // nakon pokušaja slanja, uvijek resetiramo zastavicu
      window.pokreniSlanjeRezervacije = false;
    }
  });
}

// --------- POTVRDA ---------
const potvrdaForma = document.querySelector("form[action='#']");
if (potvrdaForma) {
  potvrdaForma.addEventListener("submit", async function (e) {
    e.preventDefault();

    const submitBtn = potvrdaForma.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Provjeravam...";
    }

    const urlParams = new URLSearchParams(window.location.search);
    const email = urlParams.get("email");
    const datum = urlParams.get("datum");
    const vrijeme = urlParams.get("vrijeme");
    const kod = document.getElementById("kod").value.trim();

    if (!email || !datum || !vrijeme) {
      alert("Nedostaju podaci o terminu. Molimo vratite se na početnu stranicu.");
      window.location.href = "/";
      return;
    }

    try {
      const response = await fetch("http://localhost:3000/potvrdi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, datum, vrijeme, kod })
      });

      const text = await response.text();
      document.open();
      document.write(text);
      document.close();
    } catch (err) {
      console.error(err);
      alert("Greška pri potvrdi termina.");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Potvrdi";
      }
    }
  });
}



