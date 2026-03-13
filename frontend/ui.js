let step = 1;

const step1 = document.getElementById("step1");
const step2 = document.getElementById("step2");

document.getElementById("next1").onclick = () => {

const ime = document.getElementById("ime").value;
const email = document.getElementById("email").value;

if(!ime || !email){
alert("Unesite ime i email");
return;
}

step1.classList.remove("active");
step2.classList.add("active");

document.getElementById("s1").classList.remove("active");
document.getElementById("s2").classList.add("active");

};

document.getElementById("back1").onclick = () => {

step2.classList.remove("active");
step1.classList.add("active");

document.getElementById("s2").classList.remove("active");
document.getElementById("s1").classList.add("active");

};

document.getElementById("next2").onclick = () => {

const datum = document.getElementById("termin").value;
const vrijeme = document.getElementById("vrijeme").value;

if(!datum || !vrijeme){
alert("Odaberite termin");
return;
}

// označimo da je korisnik stvarno kliknuo "Nastavi"
window.pokreniSlanjeRezervacije = true;
document.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true }));

};

const datesDiv = document.getElementById("dates");

let startDate = new Date();

function generateDates() {
  datesDiv.innerHTML = "";

  let current = new Date(startDate);

  for (let i = 0; i < 5; i++) {
    while (current.getDay() === 0 || current.getDay() === 6) {
      current.setDate(current.getDate() + 1);
    }

    const btn = document.createElement("button");

    const day = current.getDate();
    const weekday = current.toLocaleDateString("hr", { weekday: "short" });

    btn.innerHTML = `<div>${weekday}</div><strong>${day}</strong>`;

    // datum hvatamo u ovom prolazu, ne kasnije
    const datum = current.toISOString().split("T")[0];

    btn.onclick = () => {
      document.querySelectorAll("#dates button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const terminInput = document.getElementById("termin");
      if (terminInput) {
        terminInput.value = datum;
      }

      // nakon odabira datuma prikaži i generiraj samo termine za taj dan
      if (typeof window.postaviTermineZaDatum === "function") {
        window.postaviTermineZaDatum(datum);
      } else {
        const kalendar = document.getElementById("kalendar");
        if (kalendar) kalendar.classList.add("active");
      }
    };

    datesDiv.appendChild(btn);

    current.setDate(current.getDate() + 1);
  }
}

generateDates();

document.getElementById("next").onclick = () => {
  startDate.setDate(startDate.getDate() + 5);
  generateDates();
};

document.getElementById("prev").onclick = () => {
  startDate.setDate(startDate.getDate() - 5);
  generateDates();
};
