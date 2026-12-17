import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { initializeFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// ⚠️ PEGA AQUÍ LAS CREDENCIALES REALES DE TU PROYECTO EN FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyD5RIOb7j5eRhrvcbZM9DiiyVH6yeXpCp4",
  authDomain: "pijamas-laura.firebaseapp.com",
  projectId: "pijamas-laura",
  storageBucket: "pijamas-laura.firebasestorage.app",
  messagingSenderId: "720042356911",
  appId: "1:720042356911:web:d9b6725467b77f0cff645a"
};


const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalForceLongPolling: true });

const estadoInicial = {
  config: {
    negocio: "Pijamas - Laura",
    titular: "Laura Quiroga",
    nequi: "3147466177",
    banco: "31654869581",
    gastosFijos: 0
  },
  productos: [
    { id: 1, nombre: "Pijamas niños", costo: 25000, precio: 35000 },
    { id: 2, nombre: "Pijamas pantalón y camisa con botones", costo: 46000, precio: 56000 },
    { id: 3, nombre: "Pijamas pantalón y blusa con elásticos", costo: 37000, precio: 47000 },
    { id: 4, nombre: "Pijamas pantalón y blusa con tiras", costo: 28000, precio: 38000 },
    { id: 5, nombre: "Pijamas short y blusa con elásticos", costo: 27000, precio: 37000 },
    { id: 6, nombre: "Pijamas short y blusa con botones", costo: 39000, precio: 49000 }
  ],
  clientes: [],
  ventas: []
};

let estado = JSON.parse(JSON.stringify(estadoInicial));
let carritoPedido = [];
let docRefNegocio = null;
let cancelarSuscripcion = null;

async function guardarEstado() {
  if (!docRefNegocio) return;
  try {
    await setDoc(docRefNegocio, estado);
  } catch (error) {
    alert("Error al guardar en la nube. Revisa tu conexión a internet.");
    console.error(error);
  }
}

document.getElementById("formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPass").value;
  const errDiv = document.getElementById("loginError");
  errDiv.textContent = "";

  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    errDiv.textContent = "Correo o contraseña incorrectos.";
  }
});

document.getElementById("btnCerrarSesion").addEventListener("click", () => {
  signOut(auth);
});

onAuthStateChanged(auth, (user) => {
  const vistaLogin = document.getElementById("vistaLogin");
  const vistaApp = document.getElementById("vistaApp");

  if (user) {
    vistaLogin.classList.add("d-none");
    vistaApp.classList.remove("d-none");

    docRefNegocio = doc(db, "negocios", user.uid);

    cancelarSuscripcion = onSnapshot(docRefNegocio, async (snap) => {
      if (snap.exists()) {
        estado = snap.data();
        renderizarTodo();
      } else {
        estado = JSON.parse(JSON.stringify(estadoInicial));
        await setDoc(docRefNegocio, estado);
      }
    });
  } else {
    if (cancelarSuscripcion) cancelarSuscripcion();
    vistaApp.classList.add("d-none");
    vistaLogin.classList.remove("d-none");
  }
});

function formatoCOP(valor) {
  return "$" + Math.round(Number(valor || 0)).toLocaleString("es-CO");
}

function limpiarTelefono(tel) {
  let limpio = String(tel || "").replace(/\D/g, "");
  if (limpio.length === 10 && limpio.startsWith("3")) {
    limpio = "57" + limpio;
  }
  return limpio;
}

function obtenerNombreProducto(venta) {
  if (venta.nombreProducto) return venta.nombreProducto;
  const prod = estado.productos.find(p => p.id === venta.productoId);
  return prod ? prod.nombre : "Pijama (valor manual)";
}

function calcularSaldoCliente(clienteId) {
  let comprado = 0;
  let abonado = 0;
  const historial = [];

  for (let i = 0; i < estado.ventas.length; i++) {
    const v = estado.ventas[i];
    if (v.clienteId === clienteId) {
      comprado += Number(v.total || 0);
      abonado += Number(v.abonado || 0);
      historial.push(v);
    }
  }
  return { comprado, abonado, saldo: comprado - abonado, historial };
}

async function corregirAbonoTotalCliente(clienteId) {
  const cli = estado.clientes.find(c => c.id === clienteId);
  if (!cli) return;

  const { comprado, abonado, saldo } = calcularSaldoCliente(clienteId);
  if (comprado <= 0) {
    alert(`${cli.nombre} aún no tiene pedidos registrados.`);
    return;
  }

  const entrada = prompt(
    `Corregir abono TOTAL de ${cli.nombre}\n` +
    `• Total comprado: ${formatoCOP(comprado)}\n` +
    `• Abonado registrado: ${formatoCOP(abonado)}\n` +
    `• Saldo actual: ${formatoCOP(saldo)}\n\n` +
    `Escribe cuánto dinero ha abonado REALMENTE en total (ej. 950000 o 0):`,
    abonado
  );

  if (entrada === null) return;
  const nuevoAbonoTotal = Number(entrada.replace(/\D/g, ""));

  if (isNaN(nuevoAbonoTotal) || nuevoAbonoTotal < 0) {
    alert("Ingresa un valor válido (0 o mayor).");
    return;
  }

  if (nuevoAbonoTotal > comprado) {
    alert(`El abono total no puede superar lo comprado (${formatoCOP(comprado)}).`);
    return;
  }

  let restante = nuevoAbonoTotal;
  for (let i = 0; i < estado.ventas.length; i++) {
    const v = estado.ventas[i];
    if (v.clienteId === clienteId) {
      const aplicar = Math.min(Number(v.total || 0), restante);
      v.abonado = aplicar;
      restante -= aplicar;
    }
  }

  await guardarEstado();
}

function construirHtmlDesplegablePedidos(historial, collapseId) {
  if (historial.length === 0) {
    return `
      <div class="collapse mt-2" id="${collapseId}">
        <div class="p-2 rounded bg-dark border border-secondary small text-secondary">
          Sin pedidos registrados.
        </div>
      </div>
    `;
  }

  let itemsHtml = "";
  for (let i = 0; i < historial.length; i++) {
    const v = historial[i];
    const nombrePrenda = obtenerNombreProducto(v);
    const pendienteItem = Number(v.total) - Number(v.abonado);
    const estadoBadge = pendienteItem <= 0
      ? `<span class="badge bg-success">Pagado</span>`
      : `<span class="badge bg-warning text-dark">Debe ${formatoCOP(pendienteItem)}</span>`;

    itemsHtml += `
      <li class="list-group-item bg-transparent text-light px-0 py-1 d-flex justify-content-between align-items-center border-secondary">
        <div>
          <span class="fw-semibold">${v.cantidad}x ${nombrePrenda}</span>
          <small class="text-secondary d-block">${v.fecha} • Total: ${formatoCOP(v.total)}</small>
        </div>
        ${estadoBadge}
      </li>
    `;
  }

  return `
    <div class="collapse mt-2" id="${collapseId}">
      <div class="p-2 rounded bg-dark border border-secondary">
        <small class="text-info fw-bold d-block mb-1">Detalle de lo que pidió:</small>
        <ul class="list-group list-group-flush small">
          ${itemsHtml}
        </ul>
      </div>
    </div>
  `;
}

function renderizarMetricas() {
  let ventasTotales = 0;
  let costosTotales = 0;
  let cobradoTotal = 0;

  for (let i = 0; i < estado.ventas.length; i++) {
    const v = estado.ventas[i];
    ventasTotales += Number(v.total || 0);
    costosTotales += Number(v.costoTotal || 0);
    cobradoTotal += Number(v.abonado || 0);
  }

  const utilidadBruta = ventasTotales - costosTotales;
  const utilidadNeta = utilidadBruta - Number(estado.config.gastosFijos || 0);
  const margenNeto = ventasTotales > 0 ? (utilidadNeta / ventasTotales) * 100 : 0;
  const porCobrar = ventasTotales - cobradoTotal;

  document.getElementById("kpiVentas").textContent = formatoCOP(ventasTotales);
  document.getElementById("kpiUtilidad").textContent = formatoCOP(utilidadNeta);
  document.getElementById("kpiMargen").textContent = margenNeto.toFixed(1) + "%";
  document.getElementById("kpiPorCobrar").textContent = formatoCOP(porCobrar);
}

async function registrarAbonoDirecto(clienteId, nombreCliente, saldoActual) {
  const entrada = prompt(`¿Cuánto abonó ${nombreCliente}?\nSaldo actual: ${formatoCOP(saldoActual)}`);
  if (!entrada) return;

  const monto = Number(entrada.replace(/\D/g, ""));
  if (!monto || monto <= 0) {
    alert("Ingresa un valor válido.");
    return;
  }

  let restante = monto;
  for (let i = 0; i < estado.ventas.length && restante > 0; i++) {
    const v = estado.ventas[i];
    if (v.clienteId === clienteId) {
      const deuda = v.total - v.abonado;
      if (deuda > 0) {
        const aplicar = Math.min(deuda, restante);
        v.abonado += aplicar;
        restante -= aplicar;
      }
    }
  }
  await guardarEstado();
}

function renderizarDeudores() {
  const contenedor = document.getElementById("listaDeudores");
  contenedor.innerHTML = "";
  let contadorDeudores = 0;

  for (let i = 0; i < estado.clientes.length; i++) {
    const cli = estado.clientes[i];
    const { saldo, historial } = calcularSaldoCliente(cli.id);

    if (saldo > 0) {
      contadorDeudores++;
      const pendientesTxt = historial
        .filter(v => v.total - v.abonado > 0)
        .map(v => `${v.cantidad}x ${obtenerNombreProducto(v)}`)
        .join(", ");

      const titularTxt = estado.config.titular ? ` (Titular: ${estado.config.titular})` : "";
      const detallePrendas = pendientesTxt ? ` (${pendientesTxt})` : "";
      const mensaje = `Hola ${cli.nombre}, espero que estés muy bien. Te escribimos de ${estado.config.negocio}. Te recordamos que tienes un saldo pendiente de ${formatoCOP(saldo)} por tus pijamas${detallePrendas}. Puedes transferir a: Nequi ${estado.config.nequi} o Bancolombia Ahorros ${estado.config.banco}${titularTxt}. ¡Muchas gracias!`;
      const urlWa = `https://wa.me/${cli.telefono}?text=${encodeURIComponent(mensaje)}`;
      const collapseId = `deudor_ped_${cli.id}`;

      const div = document.createElement("div");
      div.className = "item-deudor";
      div.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <div class="fw-bold">${cli.nombre}</div>
            <div class="small text-danger fw-semibold">Debe: ${formatoCOP(saldo)}</div>
          </div>
          <div class="d-flex gap-1 flex-wrap">
            <button type="button" class="btn btn-sm btn-outline-light" data-bs-toggle="collapse" data-bs-target="#${collapseId}">
              📋 Ver pedido (${historial.length})
            </button>
            <button type="button" class="btn btn-sm btn-outline-info btn-abonar" data-id="${cli.id}" data-nombre="${cli.nombre}" data-saldo="${saldo}">
              💵 Abonar
            </button>
            <button type="button" class="btn btn-sm btn-outline-warning btn-corregir-abono-cli" data-id="${cli.id}" title="Corregir abono total">
              ✏️ Abono
            </button>
            <a href="${urlWa}" target="_blank" class="btn btn-sm btn-whatsapp px-3">
              📲 Cobrar
            </a>
          </div>
        </div>
        ${construirHtmlDesplegablePedidos(historial, collapseId)}
      `;
      contenedor.appendChild(div);
    }
  }

  document.querySelectorAll(".btn-abonar").forEach(btn => {
    btn.addEventListener("click", () => {
      registrarAbonoDirecto(Number(btn.dataset.id), btn.dataset.nombre, Number(btn.dataset.saldo));
    });
  });

  document.querySelectorAll("#listaDeudores .btn-corregir-abono-cli").forEach(btn => {
    btn.addEventListener("click", () => corregirAbonoTotalCliente(Number(btn.dataset.id)));
  });

  document.getElementById("badgeDeudores").textContent = `${contadorDeudores} con deuda`;
  if (contadorDeudores === 0) {
    contenedor.innerHTML = `<p class="text-secondary text-center my-3">No hay clientes con deudas pendientes todavía.</p>`;
  }
}

async function editarTelefonoCliente(clienteId) {
  const cli = estado.clientes.find(c => c.id === clienteId);
  if (!cli) return;

  const actual = cli.telefono.replace(/^57/, "");
  const nuevo = prompt(`Editar celular de ${cli.nombre}:`, actual);
  if (!nuevo) return;

  cli.telefono = limpiarTelefono(nuevo);
  await guardarEstado();
}

async function eliminarCliente(clienteId) {
  const cli = estado.clientes.find(c => c.id === clienteId);
  if (!cli) return;

  if (!confirm(`¿Seguro que deseas eliminar a ${cli.nombre} y su historial?`)) return;

  estado.clientes = estado.clientes.filter(c => c.id !== clienteId);
  estado.ventas = estado.ventas.filter(v => v.clienteId !== clienteId);
  await guardarEstado();
}

function renderizarTodosClientes() {
  const contenedor = document.getElementById("listaTodosClientes");
  if (!contenedor) return;

  const inputBuscar = document.getElementById("buscarCliente");
  const filtro = inputBuscar ? inputBuscar.value.trim().toLowerCase() : "";
  contenedor.innerHTML = "";

  const filtrados = estado.clientes.filter(c => c.nombre.toLowerCase().includes(filtro));
  const badgeTotal = document.getElementById("totalClientesBadge");
  if (badgeTotal) badgeTotal.textContent = estado.clientes.length;

  if (filtrados.length === 0) {
    contenedor.innerHTML = `<p class="text-center text-secondary py-3 mb-0">Sin clientes para mostrar</p>`;
    return;
  }

  for (let i = 0; i < filtrados.length; i++) {
    const c = filtrados[i];
    const { comprado, abonado, saldo, historial } = calcularSaldoCliente(c.id);
    const telVisible = c.telefono.replace(/^57/, "");
    const collapseId = `cli_ped_${c.id}`;

    const div = document.createElement("div");
    div.className = "item-deudor";
    div.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <div class="fw-bold">${c.nombre} <small class="text-secondary">(${telVisible})</small></div>
          <div class="small">
            Comprado: <span class="fw-semibold">${formatoCOP(comprado)}</span> •
            Abonado: <span class="fw-semibold">${formatoCOP(abonado)}</span> •
            Estado: <span class="${saldo > 0 ? "text-danger fw-bold" : "text-success fw-bold"}">
              ${saldo > 0 ? "Debe " + formatoCOP(saldo) : "Al día"}
            </span>
          </div>
        </div>
        <div class="d-flex gap-1 flex-wrap">
          <button type="button" class="btn btn-sm btn-outline-light" data-bs-toggle="collapse" data-bs-target="#${collapseId}">
            📋 Pedido (${historial.length})
          </button>
          <button type="button" class="btn btn-sm btn-outline-warning btn-corregir-abono-cli" data-id="${c.id}" title="Corregir abono total">
            ✏️ Abono
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit-tel" data-id="${c.id}" title="Editar teléfono">
            ✏️ Tel
          </button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-del-cli" data-id="${c.id}" title="Eliminar">🗑️</button>
        </div>
      </div>
      ${construirHtmlDesplegablePedidos(historial, collapseId)}
    `;
    contenedor.appendChild(div);
  }

  document.querySelectorAll("#listaTodosClientes .btn-corregir-abono-cli").forEach(btn => {
    btn.addEventListener("click", () => corregirAbonoTotalCliente(Number(btn.dataset.id)));
  });

  document.querySelectorAll(".btn-edit-tel").forEach(btn => {
    btn.addEventListener("click", () => editarTelefonoCliente(Number(btn.dataset.id)));
  });

  document.querySelectorAll(".btn-del-cli").forEach(btn => {
    btn.addEventListener("click", () => eliminarCliente(Number(btn.dataset.id)));
  });
}

async function editarProducto(prodId) {
  const prod = estado.productos.find(p => p.id === prodId);
  if (!prod) return;

  const nuevoPrecioStr = prompt(`Nuevo precio de VENTA para "${prod.nombre}":`, prod.precio);
  if (nuevoPrecioStr === null) return;
  const nuevoPrecio = Number(nuevoPrecioStr.replace(/\D/g, ""));

  const nuevoCostoStr = prompt(`Costo de compra para "${prod.nombre}" (deja igual si no cambió):`, prod.costo);
  if (nuevoCostoStr === null) return;
  const nuevoCosto = Number(nuevoCostoStr.replace(/\D/g, ""));

  if (!nuevoPrecio || nuevoPrecio <= 0 || !nuevoCosto || nuevoCosto <= 0) {
    alert("Ingresa valores válidos mayores a 0.");
    return;
  }

  prod.precio = nuevoPrecio;
  prod.costo = nuevoCosto;
  await guardarEstado();
}

async function eliminarProducto(prodId) {
  const prod = estado.productos.find(p => p.id === prodId);
  if (!prod) return;

  if (!confirm(`¿Eliminar "${prod.nombre}" del catálogo?`)) return;

  estado.productos = estado.productos.filter(p => p.id !== prodId);
  await guardarEstado();
}

function renderizarSelectsYTablas() {
  const datalist = document.getElementById("sugerenciasClientes");
  const selProd = document.getElementById("regProducto");
  const tbodyProductos = document.getElementById("tablaProductos");

  datalist.innerHTML = "";
  for (let i = 0; i < estado.clientes.length; i++) {
    datalist.innerHTML += `<option value="${estado.clientes[i].nombre}">`;
  }

  selProd.innerHTML = `<option value="0">-- Valor manual (sin catálogo) --</option>`;
  tbodyProductos.innerHTML = "";

  for (let i = 0; i < estado.productos.length; i++) {
    const p = estado.productos[i];
    const ganancia = p.precio - p.costo;
    const margen = p.precio > 0 ? (ganancia / p.precio) * 100 : 0;

    selProd.innerHTML += `<option value="${p.id}">${p.nombre} (${formatoCOP(p.precio)})</option>`;
    tbodyProductos.innerHTML += `
      <tr>
        <td>${p.nombre}</td>
        <td>${formatoCOP(p.costo)}</td>
        <td>${formatoCOP(p.precio)}</td>
        <td class="text-success">${formatoCOP(ganancia)}</td>
        <td><span class="badge ${margen >= 25 ? "bg-success" : "bg-warning text-dark"}">${margen.toFixed(1)}%</span></td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit-prod" data-id="${p.id}" title="Editar precio">✏️</button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-del-prod" data-id="${p.id}" title="Eliminar">🗑️</button>
        </td>
      </tr>
    `;
  }

  document.querySelectorAll(".btn-edit-prod").forEach(btn => {
    btn.addEventListener("click", () => editarProducto(Number(btn.dataset.id)));
  });

  document.querySelectorAll(".btn-del-prod").forEach(btn => {
    btn.addEventListener("click", () => eliminarProducto(Number(btn.dataset.id)));
  });

  document.getElementById("cfgNegocio").value = estado.config.negocio || "";
  document.getElementById("cfgTitular").value = estado.config.titular || "";
  document.getElementById("cfgNequi").value = estado.config.nequi || "";
  document.getElementById("cfgBanco").value = estado.config.banco || "";
  document.getElementById("cfgGastos").value = estado.config.gastosFijos || 0;
}

function recalcularValorItem() {
  const prodId = Number(document.getElementById("regProducto").value);
  const cant = Number(document.getElementById("regCantidad").value || 1);
  const prod = estado.productos.find(p => p.id === prodId);
  if (prod) {
    document.getElementById("regValorItem").value = prod.precio * cant;
  }
}

function renderizarCarritoPedido() {
  const lista = document.getElementById("listaCarritoPedido");
  const lblTotal = document.getElementById("totalCarritoPedido");
  lista.innerHTML = "";

  let totalGeneral = 0;
  for (let i = 0; i < carritoPedido.length; i++) {
    totalGeneral += carritoPedido[i].total;
  }

  lblTotal.textContent = `Total Pedido: ${formatoCOP(totalGeneral)}`;
  if (document.getElementById("regModalidad").value === "Contado") {
    document.getElementById("regAbono").value = totalGeneral;
  }

  if (carritoPedido.length === 0) {
    lista.innerHTML = `<li class="list-group-item bg-transparent text-secondary px-0 py-1">Aún no has agregado pijamas (puedes agregar varias de distintos estilos).</li>`;
    return;
  }

  for (let i = 0; i < carritoPedido.length; i++) {
    const item = carritoPedido[i];
    lista.innerHTML += `
      <li class="list-group-item bg-transparent text-light px-0 py-1 d-flex justify-content-between align-items-center border-secondary">
        <span>${item.cantidad}x ${item.nombreProducto} — <strong>${formatoCOP(item.total)}</strong></span>
        <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2 btn-quitar-item" data-index="${i}">✕</button>
      </li>
    `;
  }

  document.querySelectorAll(".btn-quitar-item").forEach(btn => {
    btn.addEventListener("click", () => {
      carritoPedido.splice(Number(btn.dataset.index), 1);
      renderizarCarritoPedido();
    });
  });
}

document.getElementById("btnAgregarItem").addEventListener("click", () => {
  const prodId = Number(document.getElementById("regProducto").value);
  const cantidad = Number(document.getElementById("regCantidad").value || 1);
  const total = Number(document.getElementById("regValorItem").value || 0);

  if (cantidad <= 0 || total <= 0) {
    alert("Selecciona una pijama o escribe un valor válido.");
    return;
  }

  const prod = estado.productos.find(p => p.id === prodId);
  const nombreProducto = prod ? prod.nombre : "Pijama (valor manual)";
  const costoTotal = prod ? prod.costo * cantidad : Math.round(total * 0.72);

  carritoPedido.push({
    productoId: prodId,
    nombreProducto,
    cantidad,
    total,
    costoTotal
  });

  document.getElementById("regCantidad").value = 1;
  recalcularValorItem();
  renderizarCarritoPedido();
});

document.getElementById("regProducto").addEventListener("change", recalcularValorItem);
document.getElementById("regCantidad").addEventListener("input", recalcularValorItem);

document.getElementById("regModalidad").addEventListener("change", (e) => {
  let totalGeneral = 0;
  for (let i = 0; i < carritoPedido.length; i++) {
    totalGeneral += carritoPedido[i].total;
  }
  if (totalGeneral === 0) {
    totalGeneral = Number(document.getElementById("regValorItem").value || 0);
  }
  document.getElementById("regAbono").value = e.target.value === "Contado" ? totalGeneral : 0;
});

const inputBuscarCliente = document.getElementById("buscarCliente");
if (inputBuscarCliente) {
  inputBuscarCliente.addEventListener("input", renderizarTodosClientes);
}

document.getElementById("regNombre").addEventListener("input", (e) => {
  const nombreBuscado = e.target.value.trim().toLowerCase();
  const existente = estado.clientes.find(c => c.nombre.toLowerCase() === nombreBuscado);
  if (existente) {
    document.getElementById("regTelefono").value = existente.telefono.replace(/^57/, "");
  }
});

document.getElementById("formRegistroUnico").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = document.getElementById("regNombre").value.trim();
  const telefono = limpiarTelefono(document.getElementById("regTelefono").value);
  const modalidad = document.getElementById("regModalidad").value;
  let abonoDisponible = Number(document.getElementById("regAbono").value || 0);

  if (carritoPedido.length === 0) {
    const prodId = Number(document.getElementById("regProducto").value);
    const cantidad = Number(document.getElementById("regCantidad").value || 1);
    const total = Number(document.getElementById("regValorItem").value || 0);
    if (total <= 0) {
      alert("Agrega al menos una pijama o ingresa el valor.");
      return;
    }
    const prod = estado.productos.find(p => p.id === prodId);
    carritoPedido.push({
      productoId: prodId,
      nombreProducto: prod ? prod.nombre : "Pijama (valor manual)",
      cantidad,
      total,
      costoTotal: prod ? prod.costo * cantidad : Math.round(total * 0.72)
    });
  }

  let cliente = estado.clientes.find(c => c.nombre.toLowerCase() === nombre.toLowerCase());
  if (!cliente) {
    cliente = { id: Date.now(), nombre, telefono };
    estado.clientes.push(cliente);
  } else if (telefono) {
    cliente.telefono = telefono;
  }

  const fechaHoy = new Date().toISOString().split("T")[0];

  for (let i = 0; i < carritoPedido.length; i++) {
    const item = carritoPedido[i];
    let abonadoItem = 0;

    if (modalidad === "Contado") {
      abonadoItem = item.total;
    } else if (abonoDisponible > 0) {
      abonadoItem = Math.min(item.total, abonoDisponible);
      abonoDisponible -= abonadoItem;
    }

    estado.ventas.push({
      id: Date.now() + i + 1,
      fecha: fechaHoy,
      clienteId: cliente.id,
      productoId: item.productoId,
      nombreProducto: item.nombreProducto,
      cantidad: item.cantidad,
      total: item.total,
      costoTotal: item.costoTotal,
      abonado: abonadoItem
    });
  }

  carritoPedido = [];
  e.target.reset();
  document.getElementById("regCantidad").value = 1;
  document.getElementById("regAbono").value = 0;
  renderizarCarritoPedido();
  await guardarEstado();
  alert(`Listo: Pedido de ${nombre} guardado en la nube.`);
});

document.getElementById("formProducto").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nombre = document.getElementById("prodNombre").value.trim();
  const costo = Number(document.getElementById("prodCosto").value);
  const precio = Number(document.getElementById("prodPrecio").value);

  estado.productos.push({ id: Date.now(), nombre, costo, precio });
  e.target.reset();
  await guardarEstado();
  alert("Referencia agregada.");
});

document.getElementById("formConfig").addEventListener("submit", async (e) => {
  e.preventDefault();
  estado.config = {
    negocio: document.getElementById("cfgNegocio").value.trim(),
    titular: document.getElementById("cfgTitular").value.trim(),
    nequi: document.getElementById("cfgNequi").value.trim(),
    banco: document.getElementById("cfgBanco").value.trim(),
    gastosFijos: Number(document.getElementById("cfgGastos").value || 0)
  };
  await guardarEstado();
  alert("Cuentas guardadas.");
});

// EXPORTACIÓN PROFESIONAL A EXCEL (.XLSX) CON 4 HOJAS Y FÓRMULAS
document.getElementById("btnExportarCSV").addEventListener("click", () => {
  if (typeof XLSX === "undefined") {
    alert("La librería de Excel aún está cargando. Intenta de nuevo en 2 segundos.");
    return;
  }

  const wb = XLSX.utils.book_new();
  const fechaHoy = new Date().toISOString().split("T")[0];

  const estiloTitulo = {
    font: { bold: true, sz: 14, color: { rgb: "FFFFFF" } },
    fill: { fgColor: { rgb: "2D264B" } },
    alignment: { horizontal: "left", vertical: "center" }
  };
  const estiloEncabezado = {
    font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } },
    fill: { fgColor: { rgb: "4B3F72" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "CCCCCC" } },
      bottom: { style: "medium", color: { rgb: "2D264B" } }
    }
  };
  const estiloTotal = {
    font: { bold: true, sz: 11, color: { rgb: "1A1A1A" } },
    fill: { fgColor: { rgb: "E8E4F3" } },
    border: {
      top: { style: "medium", color: { rgb: "4B3F72" } },
      bottom: { style: "double", color: { rgb: "4B3F72" } }
    }
  };
  const formatoMoneda = '"$"#,##0';

  function aplicarEstilosTabla(ws, filaEncabezado, numCols, colsMoneda = [], filaTotal = null) {
    const rango = XLSX.utils.decode_range(ws["!ref"]);
    for (let C = 0; C < numCols; C++) {
      const refHeader = XLSX.utils.encode_cell({ r: filaEncabezado, c: C });
      if (ws[refHeader]) ws[refHeader].s = estiloEncabezado;

      if (filaTotal !== null) {
        const refTot = XLSX.utils.encode_cell({ r: filaTotal, c: C });
        if (ws[refTot]) {
          ws[refTot].s = { ...estiloTotal };
          if (colsMoneda.includes(C)) ws[refTot].z = formatoMoneda;
        }
      }
    }

    for (let R = filaEncabezado + 1; R <= rango.e.r; R++) {
      if (R === filaTotal) continue;
      const esPar = (R - filaEncabezado) % 2 === 0;
      for (let C = 0; C < numCols; C++) {
        const refCelda = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[refCelda]) continue;
        ws[refCelda].s = {
          fill: { fgColor: { rgb: esPar ? "F7F6FB" : "FFFFFF" } },
          alignment: { vertical: "center", wrapText: true },
          border: { bottom: { style: "thin", color: { rgb: "E0E0E0" } } }
        };
        if (colsMoneda.includes(C) && typeof ws[refCelda].v === "number") {
          ws[refCelda].z = formatoMoneda;
        }
      }
    }
  }

  // HOJA 1: RESUMEN GENERAL
  let ventasTotales = 0;
  let costosTotales = 0;
  let cobradoTotal = 0;
  for (let i = 0; i < estado.ventas.length; i++) {
    ventasTotales += Number(estado.ventas[i].total || 0);
    costosTotales += Number(estado.ventas[i].costoTotal || 0);
    cobradoTotal += Number(estado.ventas[i].abonado || 0);
  }
  const gastosFijos = Number(estado.config.gastosFijos || 0);
  const deudoresActivos = estado.clientes.filter(c => calcularSaldoCliente(c.id).saldo > 0).length;

  const datosResumen = [
    [`REPORTE FINANCIERO — ${estado.config.negocio.toUpperCase()}`, `Generado: ${fechaHoy}`],
    [],
    ["INDICADOR CLAVE", "VALOR"],
    ["Ventas Totales", ventasTotales],
    ["Costo de Mercancía Vendida", costosTotales],
    ["Utilidad Bruta", { f: "B4-B5" }],
    ["Gastos Fijos del Mes", gastosFijos],
    ["Utilidad Neta Real", { f: "B6-B7" }],
    ["Margen Neto (%)", ventasTotales > 0 ? { f: "B8/B4" } : 0],
    ["Dinero Recaudado (En Caja)", cobradoTotal],
    ["Cartera por Cobrar (Fiado)", { f: "B4-B10" }],
    ["Total Clientes Registrados", estado.clientes.length],
    ["Clientes con Saldo Pendiente", deudoresActivos],
    [],
    ["DATOS DE RECAUDO", "INFORMACIÓN"],
    ["Titular", estado.config.titular || "Sin registrar"],
    ["Nequi", estado.config.nequi || "Sin registrar"],
    ["Bancolombia Ahorros", estado.config.banco || "Sin registrar"]
  ];

  const wsResumen = XLSX.utils.aoa_to_sheet(datosResumen);
  wsResumen["A1"].s = estiloTitulo;
  wsResumen["B1"].s = estiloTitulo;
  aplicarEstilosTabla(wsResumen, 2, 2, [1]);
  wsResumen["B9"].z = "0.0%";
  wsResumen["B12"].z = "#,##0";
  wsResumen["B13"].z = "#,##0";
  wsResumen["A15"].s = estiloEncabezado;
  wsResumen["B15"].s = estiloEncabezado;
  wsResumen["!cols"] = [{ wch: 34 }, { wch: 24 }];
  wsResumen["!rows"] = [{ hpt: 26 }];
  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen General");

  // HOJA 2: ESTADO DE CLIENTES
  const filasClientes = [
    [`DIRECTORIO Y ESTADO DE CUENTA DE CLIENTES (${fechaHoy})`, "", "", "", "", "", "", ""],
    [],
    ["Cliente", "WhatsApp", "Estado", "Pedidos", "Detalle de Prendas Compradas", "Total Comprado", "Total Abonado", "Saldo Pendiente"]
  ];

  const clientesOrdenados = [...estado.clientes].sort((a, b) => calcularSaldoCliente(b.id).saldo - calcularSaldoCliente(a.id).saldo);

  for (let i = 0; i < clientesOrdenados.length; i++) {
    const c = clientesOrdenados[i];
    const { comprado, abonado, saldo, historial } = calcularSaldoCliente(c.id);
    const detalle = historial.length > 0
      ? historial.map(v => `${v.cantidad}x ${obtenerNombreProducto(v)} (${v.fecha})`).join(" | ")
      : "Sin pedidos";

    filasClientes.push([
      c.nombre,
      c.telefono.replace(/^57/, ""),
      saldo > 0 ? "CON DEUDA" : "AL DÍA",
      historial.length,
      detalle,
      comprado,
      abonado,
      saldo
    ]);
  }

  const filaTotCli = filasClientes.length;
  const ultimaFilaCli = filaTotCli;
  filasClientes.push([
    "TOTALES GENERALES",
    "",
    "",
    clientesOrdenados.length > 0 ? { f: `SUM(D4:D${ultimaFilaCli})` } : 0,
    "",
    clientesOrdenados.length > 0 ? { f: `SUM(F4:F${ultimaFilaCli})` } : 0,
    clientesOrdenados.length > 0 ? { f: `SUM(G4:G${ultimaFilaCli})` } : 0,
    clientesOrdenados.length > 0 ? { f: `SUM(H4:H${ultimaFilaCli})` } : 0
  ]);

  const wsClientes = XLSX.utils.aoa_to_sheet(filasClientes);
  for (let c = 0; c < 8; c++) {
    const cell = wsClientes[XLSX.utils.encode_cell({ r: 0, c })];
    if (cell) cell.s = estiloTitulo;
  }
  aplicarEstilosTabla(wsClientes, 2, 8, [5, 6, 7], filaTotCli);

  for (let i = 0; i < clientesOrdenados.length; i++) {
    const r = 3 + i;
    const celdaEstado = wsClientes[XLSX.utils.encode_cell({ r, c: 2 })];
    if (celdaEstado) {
      const tieneDeuda = celdaEstado.v === "CON DEUDA";
      celdaEstado.s = {
        ...celdaEstado.s,
        font: { bold: true, color: { rgb: tieneDeuda ? "B00020" : "0B6E31" } },
        fill: { fgColor: { rgb: tieneDeuda ? "FDECEA" : "E8F5E9" } },
        alignment: { horizontal: "center", vertical: "center" }
      };
    }
  }

  wsClientes["!autofilter"] = { ref: `A3:H${ultimaFilaCli}` };
  wsClientes["!cols"] = [
    { wch: 24 }, { wch: 15 }, { wch: 14 }, { wch: 10 },
    { wch: 46 }, { wch: 18 }, { wch: 18 }, { wch: 18 }
  ];
  wsClientes["!rows"] = [{ hpt: 26 }];
  XLSX.utils.book_append_sheet(wb, wsClientes, "Estado Clientes");

  // HOJA 3: HISTORIAL DE VENTAS
  const filasVentas = [
    [`HISTORIAL CRONOLÓGICO DE VENTAS Y ABONOS (${fechaHoy})`, "", "", "", "", "", "", "", "", ""],
    [],
    ["Fecha", "Cliente", "WhatsApp", "Referencia Pijama", "Cant.", "Total Venta", "Costo", "Ganancia", "Abonado", "Pendiente"]
  ];

  for (let i = 0; i < estado.ventas.length; i++) {
    const v = estado.ventas[i];
    const cli = estado.clientes.find(c => c.id === v.clienteId);
    const rExcel = 4 + i;
    filasVentas.push([
      v.fecha,
      cli ? cli.nombre : "Cliente eliminado",
      cli ? cli.telefono.replace(/^57/, "") : "",
      obtenerNombreProducto(v),
      Number(v.cantidad || 1),
      Number(v.total || 0),
      Number(v.costoTotal || 0),
      { f: `F${rExcel}-G${rExcel}` },
      Number(v.abonado || 0),
      { f: `F${rExcel}-I${rExcel}` }
    ]);
  }

  const filaTotVen = filasVentas.length;
  const ultimaFilaVen = filaTotVen;
  filasVentas.push([
    "TOTALES",
    "",
    "",
    "",
    estado.ventas.length > 0 ? { f: `SUM(E4:E${ultimaFilaVen})` } : 0,
    estado.ventas.length > 0 ? { f: `SUM(F4:F${ultimaFilaVen})` } : 0,
    estado.ventas.length > 0 ? { f: `SUM(G4:G${ultimaFilaVen})` } : 0,
    estado.ventas.length > 0 ? { f: `SUM(H4:H${ultimaFilaVen})` } : 0,
    estado.ventas.length > 0 ? { f: `SUM(I4:I${ultimaFilaVen})` } : 0,
    estado.ventas.length > 0 ? { f: `SUM(J4:J${ultimaFilaVen})` } : 0
  ]);

  const wsVentas = XLSX.utils.aoa_to_sheet(filasVentas);
  for (let c = 0; c < 10; c++) {
    const cell = wsVentas[XLSX.utils.encode_cell({ r: 0, c })];
    if (cell) cell.s = estiloTitulo;
  }
  aplicarEstilosTabla(wsVentas, 2, 10, [5, 6, 7, 8, 9], filaTotVen);
  wsVentas["!autofilter"] = { ref: `A3:J${ultimaFilaVen}` };
  wsVentas["!cols"] = [
    { wch: 13 }, { wch: 22 }, { wch: 14 }, { wch: 36 }, { wch: 8 },
    { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }
  ];
  wsVentas["!rows"] = [{ hpt: 26 }];
  XLSX.utils.book_append_sheet(wb, wsVentas, "Historial Ventas");

  // HOJA 4: CATÁLOGO DE PRECIOS
  const filasCatalogo = [
    ["CATÁLOGO DE PIJAMAS Y RENTABILIDAD POR PRENDA", "", "", "", ""],
    [],
    ["Referencia", "Costo Compra", "Precio Venta", "Ganancia Unitaria", "Margen (%)"]
  ];

  for (let i = 0; i < estado.productos.length; i++) {
    const p = estado.productos[i];
    const rExcel = 4 + i;
    filasCatalogo.push([
      p.nombre,
      Number(p.costo || 0),
      Number(p.precio || 0),
      { f: `C${rExcel}-B${rExcel}` },
      p.precio > 0 ? { f: `D${rExcel}/C${rExcel}` } : 0
    ]);
  }

  const wsCatalogo = XLSX.utils.aoa_to_sheet(filasCatalogo);
  for (let c = 0; c < 5; c++) {
    const cell = wsCatalogo[XLSX.utils.encode_cell({ r: 0, c })];
    if (cell) cell.s = estiloTitulo;
  }
  aplicarEstilosTabla(wsCatalogo, 2, 5, [1, 2, 3]);
  for (let i = 0; i < estado.productos.length; i++) {
    const celdaMargen = wsCatalogo[XLSX.utils.encode_cell({ r: 3 + i, c: 4 })];
    if (celdaMargen) celdaMargen.z = "0.0%";
  }
  wsCatalogo["!cols"] = [{ wch: 42 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 14 }];
  wsCatalogo["!rows"] = [{ hpt: 26 }];
  XLSX.utils.book_append_sheet(wb, wsCatalogo, "Catalogo Precios");

  XLSX.writeFile(wb, `Reporte_Pijamas_${fechaHoy}.xlsx`);
});

function renderizarTodo() {
  renderizarMetricas();
  renderizarDeudores();
  renderizarSelectsYTablas();
  renderizarTodosClientes();
  renderizarCarritoPedido();
}
