// "Mejorar membresía" (20261220100000) — igual que "Mejorar plan" de Caja.
// Con la membresía vigente se pasa a una mayor pagando la nueva menos el
// crédito de los días no usados (lo calcula la base: taxi_cotizar_mejora).

const DIAS = (p) => Math.max(Number(p?.dias_membresia) || 30, 1);
export const precioDia = (p) => Number(p?.precio || 0) / DIAS(p);
const esMembresia = (p) => p && p.activo !== false && (p.tipo_item || "membresia") === "membresia";

// "Mayor" = la que cuesta más en total que la actual. (En Caja se compara el
// precio por mes; en Taxi las membresías suelen costar lo mismo por día —
// 30 días S/ 15, 60 días S/ 30… — y así ninguna saldría como mayor.)
const precio = (p) => Number(p?.precio || 0);
export function membresiasMayores(paquetes, actualId) {
  const actual = (paquetes || []).find((p) => String(p.id) === String(actualId)) || null;
  return (paquetes || []).filter((p) => esMembresia(p) && String(p.id) !== String(actualId) && (!actual || precio(p) > precio(actual)));
}

// La más barata que da el dashboard (requisito "dashboard") o ese módulo.
// Como en Caja: primero las que cuestan más que la actual; si no hay, la
// más barata que lo da.
export function sugerirMembresia(paquetes, actualId, requisito = "dashboard") {
  const dash = (p) => (p?.dashboard && typeof p.dashboard === "object" ? p.dashboard : {});
  const actual = (paquetes || []).find((p) => String(p.id) === String(actualId)) || null;
  // "donpeje": más tokens al mes de Don Peje (IA) que la actual.
  const tokens = (p) => Number(p?.donpeje_tokens || 0);
  const cumple = (p) =>
    requisito === "donpeje"
      ? tokens(p) > tokens(actual)
      : !!dash(p).activo && (requisito === "dashboard" || (dash(p).modulos || []).includes(requisito));
  const sirven = (paquetes || []).filter((p) => esMembresia(p) && String(p.id) !== String(actualId) && cumple(p));
  if (!sirven.length) return null;
  const orden = (a, b) => Number(a.precio || 0) - Number(b.precio || 0) || (a.orden ?? 0) - (b.orden ?? 0);
  const mayores = sirven.filter((p) => !actual || precio(p) > precio(actual)).sort(orden);
  return mayores[0] || [...sirven].sort(orden)[0];
}
