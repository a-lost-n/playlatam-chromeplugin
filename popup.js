const url = "https://www.playlatam.net/";
const resultado = document.getElementById("resultado");
const refreshBtn = document.getElementById("refresh");
const cityFilter = document.getElementById("cityFilter");
const badgeFilter = document.getElementById("badgeFilter");
const tournamentFilters = document.getElementById("tournamentFilters");

let tablaOriginal = null;

function normalizeCity(s) {
  if (!s) return s;
  s = String(s).trim();
  // Remove any character that is not a Unicode letter, space or hyphen
  s = s.replace(/[^\p{L}\s-]+/gu, '');
  // Collapse multiple spaces
  s = s.replace(/\s+/g, ' ');
  const tokens = s.split(/\s+/).map(token =>
    token.split('-').map(part =>
      part.length ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part
    ).join('-')
  );
  return tokens.join(' ');
}

function normalizeEvents(s){
  const map = {
    'Pokémon VG League Challenge': 'League Challenge',
    'Pokémon GO League Challenge': 'League Challenge',
    'Pokémon VG League Cup': 'League Cup',
    'Pokémon GO League Cup': 'League Cup',
  };
  return map[s] || s;
}

function normalizeCityCell(td) {
  if (!td) return;
  // Collect visible text nodes (ignore whitespace-only nodes)
  const textNodes = Array.from(td.childNodes).filter(n => n.nodeType === Node.TEXT_NODE && /\S/.test(n.textContent));
  if (textNodes.length) {
    const raw = textNodes.map(n => n.textContent).join(' ').trim();
    const norm = normalizeCity(raw);
    // Keep first text node for the normalized text, clear others
    textNodes.forEach((n, i) => {
      if (i === 0) n.textContent = (n.textContent.startsWith(' ') ? ' ' : ' ') + norm;
      else n.textContent = '';
    });
    return;
  }

  // Fallback: rebuild text after non-text children (e.g. img)
  const raw = td.innerText || td.textContent || '';
  const norm = normalizeCity(raw);
  // Remove existing text nodes
  Array.from(td.childNodes).forEach(n => {
    if (n.nodeType === Node.TEXT_NODE) td.removeChild(n);
  });
  td.appendChild(document.createTextNode(' ' + norm));
}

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
          const ciudad = normalizeCity(celdas[1].innerText.trim());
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
        if (data.selectedCity) cityFilter.value = normalizeCity(data.selectedCity);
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
    const celdas = fila.querySelectorAll("td");
    // Add a class to the row based on the event/tournament type (celdas[2] img tooltip)
    if (celdas.length > 2) {
      const img = celdas[2].querySelector("img[data-tooltip]");
      const tooltip = img ? (img.getAttribute("data-tooltip") || "").trim() : "";
      const map = {
        'Regular Sanctioned Tournament': 'event-regular',
        'League Challenge': 'event-league-challenge',
        'Pokémon VG League Challenge': 'event-league-challenge',
        'Pokémon GO League Challenge': 'event-league-challenge',
        'League Cup': 'event-league-cup',
        'Pokémon VG League Cup': 'event-league-cup',
        'Pokémon GO League Cup': 'event-league-cup',
        'Prerelease': 'event-prerelease',
        'Special Championships': 'event-special-championship'
      };
      const cls = map[tooltip];
      if (cls) fila.classList.add(cls);
    }
      // Normalize displayed city cell (preserve flag img and other children)
      if (celdas.length > 1) normalizeCityCell(celdas[1]);

      // Add a pairings link next to the registration link in the last cell
      if (celdas.length > 0) {
        const lastTd = celdas[celdas.length - 1];
        const regLink = lastTd.querySelector("a");
        if (regLink && regLink.getAttribute("href")) {
          const href = regLink.getAttribute("href");
          // Try to extract an ID from a /tournaments/{id} path or fallback to last segment
          let id = null;
          const m = href.match(/\/tournaments\/([^\/\?#]+)/);
          if (m && m[1]) id = m[1];
          else {
            const parts = href.split('/').filter(Boolean);
            if (parts.length) id = parts.pop();
          }

          if (id && !lastTd.querySelector('.pairings-link')) {
            const pairingsA = document.createElement('a');
            pairingsA.className = 'pairings-link';
            pairingsA.href = 'https://pairings.playlatam.net/matches/' + encodeURIComponent(id);
            pairingsA.target = '_blank';
            pairingsA.title = 'Pareos';

            const icon = document.createElement('i');
            icon.className = 'small material-icons';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = 'group';
            pairingsA.appendChild(icon);

            // Accessible label for screen readers
            const sr = document.createElement('span');
            sr.textContent = ' Pareos';
            sr.style.position = 'absolute';
            sr.style.width = '1px';
            sr.style.height = '1px';
            sr.style.padding = '0';
            sr.style.margin = '-1px';
            sr.style.overflow = 'hidden';
            sr.style.clip = 'rect(0,0,0,0)';
            sr.style.whiteSpace = 'nowrap';
            pairingsA.appendChild(sr);

            // Prevent the row's click handler from also firing when clicking this link
            pairingsA.addEventListener('click', (e) => {
              e.stopPropagation();
            });

            lastTd.appendChild(pairingsA);
          }
        }
      }

      fila.style.cursor = "pointer";
      fila.addEventListener("click", () => {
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
    selectedCity: normalizeCity(ciudadSeleccionada),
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
      const ciudad = normalizeCity(celdas[1].innerText.trim());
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
      const tooltip = normalizeEvents(img ? img.getAttribute("data-tooltip").trim() : "");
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
