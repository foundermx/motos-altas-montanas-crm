# Teléfono repetido con otro vendedor: "Llegamos a un acuerdo" — Diseño

Fecha: 2026-12-29 · Estado: aprobado en conversación · Tamaño: cambio pequeño

## Por qué

Dos vendedores (de la misma o de otra sucursal) se topan con el mismo cliente. Hoy el teléfono repetido bloquea
el alta sin avisar a nadie y sin salida. En la práctica los gerentes lo arreglan por llamada; el CRM debe frenar
el alta, avisarles y dejarla pasar cuando el gerente del vendedor que lo registró primero lo autorice.

## Regla

- Al guardar un prospecto nuevo cuyo teléfono (normalizado, `phone_normalized`) ya tiene un lead vivo:
  - **del mismo usuario** (alguno de los leads con ese teléfono está asignado a quien registra) ⇒ bloqueo como
    hoy, sin botón;
  - **de otro vendedor o sin asignar**:
    - si quien registra **puede autorizar** (`prospects:authorize_exception` y cubre la sucursal del lead
      original: Director, Supervisor o gerente de esa sucursal) ⇒ ve el botón **"Llegamos a un acuerdo"** en el
      formulario y, al presionarlo, el alta pasa;
    - si no ⇒ no se guarda; se crea una solicitud (una abierta por vendedor + teléfono) y se avisa a los
      gerentes de la sucursal del lead original y de la sucursal del lead nuevo, al Director y al Supervisor.
      El vendedor lee: "Este cliente ya lo atiende otro vendedor. Avisamos a los gerentes; podrás registrarlo
      cuando lleguen a un acuerdo."
- La solicitud aparece en **Autorizaciones** (sección propia, cuenta en el contador del menú). La ven los
  gerentes de las dos sucursales, el Director y el Supervisor. **"Llegamos a un acuerdo"** solo lo pueden
  presionar el gerente de la sucursal del lead original, el Director y el Supervisor; también hay **"Rechazar"**
  (el primer vendedor se queda con el cliente).
- Al autorizar o rechazar se avisa al vendedor y el aviso de los demás cambia a "resuelta".
- La autorización **no vence**, vale para **un** alta de **ese** teléfono por **ese** vendedor; se consume al
  guardar.
- El lead original no se toca. Moverlo o no es decisión de ellos (asignación / cambio de sucursal manuales).

## No-objetivos

- Nombre repetido: sigue siendo solo advertencia (homónimos).
- Editar el teléfono de un lead existente: sigue el bloqueo de hoy.
- Fusionar o transferir leads automáticamente.

## Enfoques considerados

1. **Tabla propia `prospect_duplicate_requests` + sección en Autorizaciones (elegido).** Mismo molde que los
   cambios de WhatsApp (#74): tabla pequeña, acciones request/decide, sección en la página y suma al contador.
2. Reusar `prospect_creation_exceptions` con un `kind`: esa tabla está atada a vencidos (`overdueCount`,
   vencimiento al final del día, deshacer, vendedores bloqueados); habría que filtrar por tipo en cada consulta.
3. Bandera en el prospecto original ("se permite duplicar a X"): no deja historial ni flujo de aviso.

## Decisiones del constructor

- Permiso: se reusa `prospects:authorize_exception` (los mismos autorizadores, misma página); sin permiso nuevo.
- El aviso se crea al **guardar** (no al salir del campo) para no mandar avisos por teclear.
- El alta con acuerdo propio (autorizador que registra) queda en la bitácora (`prospect.created` con metadata),
  sin fila de solicitud.
- Un rechazo no es definitivo: si el vendedor vuelve a intentarlo se abre otra solicitud.
- La sucursal que autoriza se lee en vivo del lead original (si lo movieron, decide su gerente actual).
