const url = "https://www.playlatam.net/";
const resultado = document.getElementById("resultado");
const refreshBtn = document.getElementById("refresh");
const cityFilter = document.getElementById("cityFilter");
const badgeFilter = document.getElementById("badgeFilter");
const tournamentFilters = document.getElementById("tournamentFilters");

let tablaOriginal = null;

async function cargarTabla() {
  resultado.innerText = "Cargando...";
  cityFilter.innerHTML = '<option value="all">Todas</option>';
  badgeFilter.innerHTML = '<option value="all">Todos</option>';

  try {
    const response = await fetch(url);
    const html = await response.text();

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const tabla = doc.querySelector("table");

    if (tabla) {
      tablaOriginal = tabla.cloneNode(true);
      renderTabla(tabla);

      // Extraer ciudades y juegos únicas
      const filas = tabla.querySelectorAll("tr");
      const ciudades = new Set();
      const juegos = new Set();

      filas.forEach(fila => {
        const celdas = fila.querySelectorAll("td");

        if (celdas.length > 1) {
          const ciudad = celdas[1].innerText.trim();
          if (ciudad) ciudades.add(ciudad);
        }

        if (celdas.length > 3) {
          const span = celdas[3].querySelector("span[data-badge-caption]");
          if (span) {
            const juego = span.getAttribute("data-badge-caption").trim();
            if (juego) juegos.add(juego);
          }
        }
      });

      ciudades.forEach(ciudad => {
        const option = document.createElement("option");
        option.value = ciudad;
        option.textContent = ciudad;
        cityFilter.appendChild(option);
      });

      juegos.forEach(juego => {
        const option = document.createElement("option");
        option.value = juego;
        option.textContent = juego;
        badgeFilter.appendChild(option);
      });

      // Restaurar filtros guardados
      chrome.storage.local.get(["selectedCity", "selectedJuego", "selectedTournaments"], (data) => {
        if (data.selectedCity) cityFilter.value = data.selectedCity;
        if (data.selectedJuego) badgeFilter.value = data.selectedJuego;

        if (Array.isArray(data.selectedTournaments)) {
          const checkboxes = tournamentFilters.querySelectorAll("input[type=checkbox]");
          checkboxes.forEach(cb => {
            cb.checked = data.selectedTournaments.includes(cb.value);
          });
        }

        filtrar();
      });

    } else {
      resultado.innerText = "No se encontró ninguna tabla en la página.";
    }
  } catch (error) {
    resultado.innerText = "Error al obtener la tabla: " + error;
  }
}

function renderTabla(tabla) {
  resultado.innerHTML = tabla.outerHTML;

  const filas = resultado.querySelectorAll("tr");
  filas.forEach((fila, i) => {
    if (i === 0) return;
    fila.style.cursor = "pointer";
    fila.addEventListener("click", () => {
      const celdas = fila.querySelectorAll("td");
      if (celdas.length > 0) {
        const lastTd = celdas[celdas.length - 1];
        const link = lastTd.querySelector("a");
        if (link && link.getAttribute("href")) {
          const href = link.getAttribute("href");
          const fullUrl = url + href.replace(/^\//, "");
          window.open(fullUrl, "_blank");
        }
      }
    });
  });
}

function filtrar() {
  if (!tablaOriginal) return;

  const ciudadSeleccionada = cityFilter.value;
  const juegoSeleccionado = badgeFilter.value;
  const torneosSeleccionados = [...tournamentFilters.querySelectorAll("input[type=checkbox]:checked")].map(cb => cb.value);

  // Guardar en storage
  chrome.storage.local.set({
    selectedCity: ciudadSeleccionada,
    selectedJuego: juegoSeleccionado,
    selectedTournaments: torneosSeleccionados
  });

  const tablaFiltrada = tablaOriginal.cloneNode(true);
  const filas = tablaFiltrada.querySelectorAll("tr");

  filas.forEach((fila, i) => {
    if (i === 0) return;
    const celdas = fila.querySelectorAll("td");
    let mostrar = true;

    // Filtro por ciudad
    if (celdas.length > 1) {
      const ciudad = celdas[1].innerText.trim();
      if (ciudadSeleccionada !== "all" && ciudad !== ciudadSeleccionada) {
        mostrar = false;
      }
    }

    // Filtro por juego
    if (celdas.length > 3) {
      const span = celdas[3].querySelector("span[data-badge-caption]");
      const juego = span ? span.getAttribute("data-badge-caption").trim() : "";
      if (juegoSeleccionado !== "all" && juego !== juegoSeleccionado) {
        mostrar = false;
      }
    }

    // Filtro por torneo (checkbox múltiple)
    if (celdas.length > 2) {
      const img = celdas[2].querySelector("img[data-tooltip]");
      const tooltip = img ? img.getAttribute("data-tooltip").trim() : "";
      if (torneosSeleccionados.length > 0 && !torneosSeleccionados.includes(tooltip)) {
        mostrar = false;
      }
    }

    if (!mostrar) fila.style.display = "none";
  });

  renderTabla(tablaFiltrada);
}

// Eventos
refreshBtn.addEventListener("click", cargarTabla);
cityFilter.addEventListener("change", filtrar);
badgeFilter.addEventListener("change", filtrar);
tournamentFilters.addEventListener("change", filtrar);

cargarTabla();
