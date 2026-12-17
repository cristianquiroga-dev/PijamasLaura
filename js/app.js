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
    negocio: "Pijamas",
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
    const { comprado, saldo, historial } = calcularSaldoCliente(c.id);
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
            Estado: <span class="${saldo > 0 ? "text-danger fw-bold" : "text-success fw-bold"}">
              ${saldo > 0 ? "Debe " + formatoCOP(saldo) : "Al día"}
            </span>
          </div>
        </div>
        <div class="d-flex gap-1">
          <button type="button" class="btn btn-sm btn-outline-light" data-bs-toggle="collapse" data-bs-target="#${collapseId}">
            📋 Pedido (${historial.length})
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary btn-edit-tel" data-id="${c.id}" title="Editar teléfono">✏️</button>
          <button type="button" class="btn btn-sm btn-outline-danger btn-del-cli" data-id="${c.id}" title="Eliminar">🗑️</button>
        </div>
      </div>
      ${construirHtmlDesplegablePedidos(historial, collapseId)}
    `;
    contenedor.appendChild(div);
  }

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

document.getElementById("btnExportarCSV").addEventListener("click", () => {
  let csv = "Cliente;Telefono;Detalle Pedido;Total Comprado;Total Abonado;Saldo Pendiente\n";
  for (let i = 0; i < estado.clientes.length; i++) {
    const c = estado.clientes[i];
    const { comprado, abonado, saldo, historial } = calcularSaldoCliente(c.id);
    const detalle = historial.map(v => `${v.cantidad}x ${obtenerNombreProducto(v)}`).join(" | ");
    csv += `${c.nombre};${c.telefono};${detalle};${comprado};${abonado};${saldo}\n`;
  }
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "clientes_pijamas.csv";
  link.click();
});

function renderizarTodo() {
  renderizarMetricas();
  renderizarDeudores();
  renderizarSelectsYTablas();
  renderizarTodosClientes();
  renderizarCarritoPedido();
}
