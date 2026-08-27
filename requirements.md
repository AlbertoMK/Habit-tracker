# Habit tracker

## Contexto

Se quiere construir una web para trackear hábitos de una persona.

Esta web será desplegada en una Raspberry Pi con Docker. Debe tener todo el frontend y backend unidos, con algún sistema de persistencia que aguante problemas con los contenedores o la infraestructura.

El criterio de éxito del proyecto está definido por los requisitos funcionales y no funcionales de este documento, así como por tener todo lo necesario para ser desplegado con un solo comando: definición del contenedor, sistema de persistencia listo, y código de la web (backend y frontend).

Se define como **tarea** a las unidades que componen un hábito. Por ejemplo, si mi hábito es salir a correr 2 veces a la semana, debo poder ver 2 tareas de correr en mi calendario semanal.

La web **no es multiusuario**: no hace falta particionar la base de datos por usuario, ni implementar login ni autenticación de ningún tipo. Al tener acceso a la web se ven los datos del único usuario existente.

---

## 1. Modelo de hábitos

### 1.1 Definición general
Un hábito tiene:
- **Título** (obligatorio).
- **Quote** (opcional): frase motivacional libre asociada al hábito.
- **Recurrencia** (**obligatoria**, ver 1.2): un hábito, por definición, es algo que se repite en el tiempo — no existe la opción de crear un hábito sin recurrencia.
- **Fecha de finalización** (opcional).
- **Tipo de valor**: booleano o numérico (ver 1.3).
- **Categoría** (opcional, ver sección 5): un hábito pertenece a **como máximo 1 categoría**.
- **Icono**: elegido de un set predefinido de iconos SVG (ver sección 5.3). El icono del hábito es independiente del icono de su categoría.
- **Color**: cada hábito tiene su propio **color** (elegido de una paleta de tonos pastel, ver sección 8bis.1), independiente del color de su categoría. Al crear un hábito dentro de una categoría, el color se **pre-rellena heredando el color de la categoría** como valor por defecto, pero el usuario puede cambiarlo libremente por hábito. Este color se usa de forma consistente como acento visual en **toda la aplicación** allí donde ese hábito aparece representado: tarjetas, iconos, gráficos, heatmaps, badges de racha, cabecera de su página de detalle, etc. — nunca un color genérico cuando el contexto es un hábito concreto.

### 1.2 Recurrencia
- La recurrencia es **obligatoria**: al crear cualquier hábito, el usuario debe definir siempre un par **(X veces, Y periodo)**, donde Y ∈ {día, semana, mes}. Ejemplo: "3 veces por semana". No existe un estado de "hábito sin recurrencia".
- Los periodos "semana" y "mes" se calculan como **periodos naturales**: semana = lunes a domingo (L-D), mes = mes de calendario. El cumplimiento del objetivo de un periodo se evalúa dentro de esos límites naturales, no en ventanas móviles.
- El usuario puede, opcionalmente, **asignar manualmente los días de la semana** en los que se realizarán las X repeticiones (asignación inicial). Si no lo hace, el sistema realiza la **auto-asignación** de los días dentro del periodo (ver sección 3, "Recomendaciones de calendario").
- Regla general de asignación: salvo que la recurrencia sea "X veces al día", un hábito **no debe tener más de una tarea asignada el mismo día**.

### 1.3 Tipos de valor

#### Booleano
El hábito se marca como completado o no completado (sí/no) para cada tarea.

#### Numérico
- El umbral numérico es **fijo por hábito** (no varía por periodo ni por repetición).
- Al definir el hábito, el usuario elige el **tipo de comparación del umbral**:
  - **Mínimo** (por encima del umbral): el objetivo se cumple si el valor registrado es ≥ umbral. Ej. "correr al menos 5 km".
  - **Máximo** (por debajo del umbral): el objetivo se cumple si el valor registrado es ≤ umbral. Ej. "fumar como máximo 3 cigarros".
- **Unidades**: estándar predefinidas — **km, minutos, veces** — o **custom**, creada por el usuario indicando solo un nombre (sin símbolo/abreviatura independiente).
- Al completar una tarea, el usuario **introduce la cantidad exacta** conseguida (nunca un simple sí/no).
- Si el valor introducido no queda en el lado correcto del umbral, la tarea/objetivo se marca como **no logrado**, pero el valor se tiene en cuenta para el cálculo de **progresión**: cuanto más cerca del umbral, mejor progresión (ver sección 6, Afinidad al objetivo).
- **Modo de umbral con recurrencia de varias veces por periodo:** cuando el hábito numérico tiene recurrencia "X veces / periodo", el usuario elige explícitamente, al crear/editar el hábito, entre:
  - **Acumulado**: el umbral se evalúa sobre la **suma** de todos los registros del periodo. Ej. objetivo "5 km a la semana" se cumple si la suma de todas las carreras registradas esa semana ≥ 5 km, sin importar cuánto sumó cada registro individual.
  - **Individual**: el umbral se evalúa por cada tarea/registro por separado. El objetivo del periodo se considera cumplido si **al menos X registros** (las X repeticiones definidas) cumplen individualmente el umbral, sin importar si hay registros adicionales que no lo cumplen.
- **Registros libres (no planificados):** el usuario puede dar de alta un registro de cualquier hábito en cualquier momento, aunque no hubiera una tarea planificada ese día (ej. una carrera extra no asignada). Se computan igual que los registros de tareas planificadas a efectos de cumplimiento del periodo (acumulado o individual).
- **Registros excedentes en modo individual:** si ya se alcanzó el número de repeticiones requeridas (X) cumpliendo el umbral, cualquier registro adicional dentro del mismo periodo sigue siendo **visible** en el histórico/calendario, pero **no se tiene en cuenta** para el cálculo de cumplimiento de ese periodo.

### 1.4 Módulo centralizado de cumplimiento
Debe existir un **módulo/servicio centralizado ("manager") de cálculo de cumplimiento de objetivos**, única fuente de verdad sobre si un hábito/periodo está cumplido o no. Todas las pantallas (hoy, calendario, hábito, categoría, estadísticas, reportes por email) deben consultar este módulo para mostrar el estado, garantizando consistencia total: si el objetivo del periodo está conseguido según este módulo, debe reflejarse igual en cualquier vista de la aplicación.

### 1.5 Edición, archivado y eliminación
- Debe poder editarse cualquier entrada: hábitos, registros/completados pasados, fechas, etc.
- **Archivado ("ya no es mi hábito"):** acción distinta e independiente de la eliminación. Marca el hábito como **inactivo**:
  - Deja de **planificarse**: no se generan nuevas tareas futuras para ese hábito (ni por auto-asignación ni por asignación manual).
  - Deja de **tenerse en cuenta** en los flujos hacia delante: no aparece en la vista "Hoy", no se considera en el algoritmo de auto-asignación/reasignación (secciones 2 y 3), no genera recordatorios (sección 4.2), y no participa en el cálculo de afinidad al objetivo **a partir de la fecha de archivado** (ni a nivel global ni de nuevas ventanas).
  - **No elimina ni oculta** su contenido histórico: todo su progreso, registros y tareas pasadas se conservan íntegros y siguen siendo visibles y consultables en cualquier reporte, gráfico o estadística que cubra fechas anteriores al archivado (heatmap, gráfico de línea, reportes por email de periodos ya cerrados, vista de detalle del hábito).
  - El hábito archivado sigue siendo accesible desde su página de detalle (vista 5) para consulta histórica, y puede **reactivarse** en cualquier momento (vuelve a planificarse y a tenerse en cuenta con normalidad desde la fecha de reactivación).
  - En el listado de la vista "Objetivos" (vista 2), los hábitos archivados se muestran separados/diferenciados de los activos (p. ej. sección "Archivados"), no mezclados con los activos.
- **Eliminación de hábito:** acción distinta, **destructiva** y en cascada. Elimina todos sus datos asociados (tareas planificadas, registros/completados históricos, configuración de recordatorios). A diferencia del archivado, **no se conserva ningún histórico** tras la eliminación.
- **Eliminación de categoría:** los hábitos que pertenecían a ella quedan **sin categoría** (los hábitos y sus datos no se eliminan).

---

## 2. Interacción de completar tarea

- Tanto para hábitos **booleanos** como **numéricos**, completar una tarea se hace mediante el mismo componente de **slider** (deslizar hasta el final para completar), en vez de un checkbox tradicional.
- **Booleano:** al llegar al final del slider, la tarea queda marcada como completada directamente.
- **Numérico:** al llegar al final del slider, se **abre un modal** donde el usuario introduce el **valor exacto** conseguido (cantidad + unidad del hábito). Al confirmar, se registra el valor y se recalcula el cumplimiento vía el módulo centralizado (1.4).
- **"No voy a completar esta tarea":** opción disponible sobre cualquier tarea planificada.
  - Al marcarla, la tarea se marca directamente como **fallida** (cuenta negativamente en el cumplimiento del periodo y en la afinidad al objetivo).
  - Justo después, si todavía quedan días disponibles en el periodo natural en curso sin tarea asignada de ese hábito, el sistema **pregunta al usuario si desea mover/reasignar** esa repetición a otro día concreto (algoritmo de selección de día: ver sección 3.2). La reasignación siempre requiere confirmación explícita del usuario; nunca es automática/silenciosa.
  - Este flujo de reasignación **no aplica a hábitos con recurrencia diaria** ("X veces al día"), ya que todos los días tienen su propia ocurrencia del hábito por definición.

---

## 3. Calendario y recomendaciones

### 3.1 Auto-asignación inicial (recomendaciones de calendario)
- Cuando el usuario no asigna manualmente los días de la semana al crear/editar un hábito con recurrencia, el sistema **auto-asigna** los X días dentro del periodo de forma **lo más uniforme posible** (ej. "3 veces por semana" → lunes/miércoles/viernes en vez de lunes/martes/miércoles).
- El cálculo debe evitar, cuando sea posible, colisiones de categoría (mismo día que otra tarea de un hábito de la misma categoría).
- **Regla anti-bucle (obligatoria):** el sistema calcula de antemano, para todo el periodo completo, si existe una distribución uniforme sin colisión de categoría.
  - Si existe, se aplica directamente sin preguntar nada.
  - Si NO existe ninguna distribución libre de colisión de categoría (p. ej. por coincidencia de mínimo común múltiplo de periodos entre hábitos de la misma categoría), el sistema pregunta **una única vez por operación** (nunca día por día, nunca de forma recurrente): *"No es posible evitar solapamiento de categoría este periodo, ¿continuar igualmente con la mejor distribución uniforme posible?"*. La respuesta se aplica de una vez a todo el periodo.
  - Si el usuario **rechaza** continuar con solapamiento, el sistema **no crea ninguna auto-asignación** para ese hábito/periodo y muestra un aviso explicando que no se pudo generar una distribución sin solapamiento, pidiendo al usuario que **asigne los días manualmente**.

### 3.2 Algoritmo de reasignación (tras "No voy a completar esta tarea")
1. Se busca el **primer día disponible** dentro del periodo natural en curso (semana o mes) que no tenga ya una tarea de ese mismo hábito.
2. Por defecto, se evita también proponer un día que ya tenga una tarea de **otro hábito de la misma categoría**.
3. Si no existe ningún día que cumpla ambas condiciones dentro del periodo actual, el sistema pregunta al usuario si desea **saltarse la restricción de categoría** y mover la tarea al primer día disponible que solo cumpla la condición 1.
4. Si tampoco hay ningún día disponible en absoluto dentro del periodo (todos los días ya tienen tarea de ese hábito), la tarea permanece fallida sin reasignación posible en ese periodo.
5. Este algoritmo **no aplica a hábitos con recurrencia diaria**.

### 3.3 Asignación manual
El usuario puede asignar manualmente o editar libremente las tareas del calendario en cualquier momento (mover, crear o eliminar una tarea de un día concreto).

---

## 4. Notificaciones por email

### 4.1 Configuración
El usuario puede asignar una dirección de correo a la que se enviarán todos los emails (recordatorios y reportes).

### 4.2 Recordatorios por hábito
Cada hábito puede tener, opcionalmente, un **array de horas del día** configurables. A cada una de esas horas, si la tarea del hábito correspondiente a ese día todavía no ha sido marcada como completada, se envía un email de recordatorio.

### 4.3 Reportes detallados
- El envío de los reportes (diario, semanal, mensual) se realiza mediante **3 endpoints HTTP** dedicados (uno por tipo de reporte). Al ser invocados, generan y envían el email con el reporte correspondiente.
- La periodicidad de disparo de estos 3 endpoints se gestiona **fuera de la aplicación**, mediante **cron jobs del sistema operativo de la Raspberry Pi** que invocan el endpoint correspondiente. La aplicación no necesita un scheduler interno para estos reportes.
- **Ventanas de comparación por tipo de reporte:**
  - **Diario:** gráficas comparando los **últimos 5 días**.
  - **Semanal:** comparación con la **semana anterior**.
  - **Mensual:** comparación con el **mes anterior**.
- **Contenido:** cada reporte debe incluir datos de **todos los hábitos activos por separado**, el **agregado global** (afinidad global, resumen general), y **todas las combinaciones/agrupaciones útiles adicionales** que aporten valor (ej. desglose por categoría, comparativas cruzadas entre hábitos de la misma categoría). Cuanto más completo y con más visualizaciones útiles, mejor — no limitarse a un resumen mínimo.
- **Seguridad:** estos endpoints (y la aplicación en general) **no implementan autenticación ni autorización**. Toda la protección de acceso se delega a la infraestructura: la aplicación se desplegará detrás de una VPN en una red privada, fuera del alcance de este documento.

### 4.4 Envío de email
Se realiza vía **SMTP de Gmail**, usando una **contraseña de aplicación** de la cuenta de Gmail. Las credenciales (usuario y contraseña de aplicación) se configuran como **variables de entorno** del contenedor Docker, nunca hardcodeadas en el código ni en la imagen.

---

## 5. Categorías e iconografía

### 5.1 Categorías
- Un hábito puede pertenecer a **como máximo 1 categoría** (relación 1 a 1, no múltiple).
- Las categorías las crea el usuario libremente, definiendo: **nombre**, **color** e **icono**.
- Sobre cada categoría se visualizan progresos y estadísticas específicas (ver sección 7).

### 5.2 Iconos de hábito
Los hábitos también tienen un **icono** propio, independiente del icono de su categoría.

### 5.3 Set de iconos SVG
Debe existir un **set de iconos SVG predefinido** para elegir tanto en categorías como en hábitos:
- Todos los iconos deben compartir el **mismo estilo visual** (mismo grosor de línea, mismo enfoque outline/filled, misma paleta de referencia).
- El set debe **cubrir todas las temáticas habituales de categorías de hábitos** (salud/deporte, alimentación, trabajo/productividad, estudio, finanzas, ocio/hobbies, mindfulness/bienestar, social/relaciones, hogar, creatividad, etc.).
- Debe haber **múltiples iconos disponibles por temática** para dar variedad de elección dentro de un mismo grupo temático.

---

## 6. Afinidad al objetivo

Porcentaje que refleja cómo de consistente ha sido el usuario recientemente con sus hábitos. Se muestra en las páginas de estadísticas y en los reportes por email.

- **Ámbito:** la afinidad se calcula **a nivel de cuenta (global)** y también **a nivel de hábito individual** (mismo cálculo, aplicado solo a ese hábito, visible en su página de detalle).
- **Ventana de cálculo:** últimos **14 días naturales**.
- **Hábitos con periodo día/semana:** se cuentan las tareas/periodos ya resueltos (completados vs. fallidos) dentro de la ventana de 14 días.
- **Hábitos con periodo mensual:** como el mes no cierra hasta que termina, se usa el **progreso parcial hacia el umbral del mes en curso**: se calcula la fracción del objetivo mensual ya alcanzada en proporción al tiempo transcurrido del mes (ej. 15 de 30 días del mes con 60% del objetivo ya completado puntúa por encima de lo esperado). Si la ventana de 14 días solapa un cambio de mes, se combina con el resultado del mes anterior ya cerrado.
- **Fórmula:** afinidad (%) = cumplimiento ponderado de todas las tareas/periodos evaluables en la ventana ÷ total esperado en la ventana. No se pondera por recencia (todos los días de la ventana pesan igual).
- **Afinidad global (cuenta):** promedio de la afinidad de todos los hábitos activos en la ventana. Es la que se muestra en estadísticas/reportes generales y de la que se guarda histórico para visualizar su evolución en el tiempo (gráfico).

---

## 7. Vistas de la aplicación

1. **Vista "Hoy" (home):** lista de tareas del día actual, cada una con su slider de completar (sección 2). Incluye un **calendario** (mini-calendario navegable: vista semana/mes) desde el que se puede consultar y navegar a otros días, ver tareas planificadas de días pasados/futuros, y acceder a la asignación manual/edición de tareas (sección 3.3).
2. **Vista "Objetivos" (todos los hábitos):** listado de todos los hábitos activos con su estado/progreso resumido (cumplido/no cumplido del periodo en curso, icono, categoría). Punto de entrada para crear un nuevo hábito (vista 4) y para navegar al detalle de cada hábito (vista 5).
3. **Vista "Estadísticas":**
   - Heatmap por hábito.
   - **Heatmap combinado de todos los hábitos**: una fila por hábito, mostrando los **últimos 10 días** en columnas, para poder comparar de un vistazo el comportamiento reciente de todos los hábitos a la vez.
   - Gráfico de línea de progreso de completitud de un hábito en el tiempo.
   - Gráfico/barra de evolución de la afinidad al objetivo (global) en el tiempo.

### 7.1 Especificación de celda de heatmap (definición detallada)
Aplica tanto al heatmap individual por hábito como al heatmap combinado (7, punto 3). Cada celda representa un hábito en un día concreto:
- **Sin datos** (no había tarea planificada ni registro ese día): celda neutra sin relleno de color (tono de fondo/superficie), esquinas redondeadas, sin borde de estado.
- **Sin datos pero se esperaba (tarea planificada no completada, aún no marcada como fallida — ej. día pasado sin registro)**: se trata visualmente igual que "fallida" (ver abajo) una vez el día ha finalizado.
- **Hábito con 1 vez/periodo, cumplido ese día**: celda rellena con el **color del hábito** (relleno completo), esquinas redondeadas, **borde verde**.
- **Hábito con 1 vez/periodo, fallido ese día**: celda con relleno de **rayas diagonales** en un gris más oscuro que el fondo (patrón, no un color plano) para diferenciarla claramente de "sin datos", esquinas redondeadas, **borde rojo**.
- **Hábito con varias veces/periodo** (ej. 3 veces/semana): la celda de un día dentro de un periodo en curso muestra el **color del hábito con una intensidad proporcional** a las repeticiones ya logradas del periodo hasta ese momento (ej. 2 de 3 repeticiones logradas → ~67% de intensidad de color en los días con registro de esa semana). El **borde de estado (verde/rojo) solo se aplica cuando el periodo ya ha cerrado**: verde si terminó cumplido, rojo (con el patrón de rayas si terminó sin cumplir) si no. Mientras el periodo está en curso, la celda no lleva borde de estado (coherente con la regla de rachas/afinidad de que un periodo no resuelto no cuenta como cumplido ni fallido).
- Esta especificación de color/patrón/borde debe reutilizarse consistentemente en cualquier heatmap de la aplicación (vista Estadísticas, detalle de hábito, detalle de categoría).
4. **Formulario de creación/edición de hábito:** formulario (modal o página) para crear un hábito nuevo, editar uno existente (incluye edición de registros/completados pasados y fechas), **archivarlo** ("ya no es mi hábito") o **eliminarlo** — ver reglas y diferencias entre archivado y eliminación en 1.5.
5. **Vista de detalle por categoría y por hábito:** página propia por cada categoría y por cada hábito individual, con opciones de edición/eliminación y estadísticas propias (heatmap, progreso, afinidad) acotadas a esa categoría o hábito.

---

## 8. Stack técnico y arquitectura

- **Frontend:** React + TypeScript.
- **Framework:** **Next.js** (App Router), que integra frontend y backend en un único proyecto y un único proceso Node.js, cumpliendo el requisito de "todo el frontend y backend unidos" sin necesidad de un servicio API separado.
- **Aclaración de arquitectura (importante para el equipo de desarrollo):** aunque frontend y backend viven en el mismo proyecto/proceso, **sigue existiendo separación cliente/servidor**. El navegador nunca accede directamente a la base de datos:
  - El código que corre en el navegador (componentes cliente, sliders, formularios) invoca **Server Actions** o **API routes** de Next.js.
  - Ese código de Server Actions/API routes se ejecuta **en el servidor** (mismo proceso/contenedor), y es ahí donde se abre la conexión a la base de datos y se realizan las operaciones de lectura/escritura.
  - Next.js unifica el **repositorio de código y el despliegue** (un solo build, un solo contenedor), no elimina la frontera de red cliente-servidor.
- **Base de datos:** **SQLite**, con el fichero de base de datos ubicado en un **volumen Docker persistente** externo al contenedor. Así, si el contenedor se destruye o se recrea (actualización de imagen, reinicio de la Raspberry Pi, fallo del contenedor), los datos sobreviven en el volumen.
- **Despliegue:** un único contenedor Docker (definido con `Dockerfile` + `docker-compose.yml` o equivalente) que se levanta con un solo comando, incluyendo la app Next.js y el volumen de persistencia de SQLite ya configurado.
- **Backups:** fuera del alcance de la aplicación. El volumen persistente garantiza que los datos sobreviven a la destrucción/recreación del contenedor; la gestión de copias de seguridad adicionales del fichero SQLite la realiza el usuario manualmente fuera de este proyecto.

---

## 8bis. Diseño visual y experiencia gamificada (UX)

Esta sección define con precisión cómo debe sentirse y comportarse la interfaz, con el objetivo de generar una experiencia "dopaminérgica" — satisfactoria, simple de un vistazo, y adictiva de usar en el buen sentido — inspirada en **Duolingo** como referencia principal (elementos grandes, colores vivos, iconografía muy reconocible, celebraciones frecuentes, tono alegre no infantil).

### 8bis.1 Identidad visual y temas
- La aplicación debe soportar **modo claro y modo oscuro**, con posibilidad de cambiar entre ambos desde ajustes.
- **Paleta de colores parametrizable:** en la pantalla de ajustes, el usuario puede **elegir su propia paleta de colores** (al menos el color de acento principal; idealmente también colores secundarios de apoyo). El sistema de diseño debe construirse sobre variables/tokens de color (no colores hardcodeados en componentes) para que este cambio de paleta se propague a toda la aplicación (botones, sliders, gráficos, iconos de racha, etc.) de forma consistente, en ambos temas claro y oscuro.
- **Colores seleccionables (hábitos y categorías):** los colores que el usuario puede elegir para un hábito o una categoría (sección 1.1 y 5.1) deben ser **tonos pastel**, coherentes entre sí (misma saturación/luminosidad aproximada) para que convivan bien visualmente en tarjetas, heatmaps y gráficos sin resultar estridentes ni descoordinados entre hábitos distintos.
- Estilo general: elementos **grandes y simples**, tipografía con jerarquía clara (números y estados importantes en tamaño grande), evitar pantallas densas con mucho texto pequeño.

### 8bis.2 Navegación contextual (acciones siempre disponibles sobre el modelo visible)
- Regla de diseño obligatoria: **toda acción relacionada con una instancia de un modelo de datos debe poder realizarse desde cualquier pantalla donde esa instancia esté visible**, sin necesidad de navegar a una pantalla distinta primero.
  - Ejemplo: si una tarjeta de hábito es visible en la vista "Hoy", en la vista "Objetivos", en su categoría o en su propio detalle, debe poder completarse, editarse, archivarse o eliminarse **desde ese mismo punto** (p. ej. mediante un menú contextual o acciones rápidas en la propia tarjeta), sin obligar a entrar primero al detalle del hábito.
  - Esto aplica a todas las entidades: hábitos, categorías, tareas/registros individuales.
- El objetivo es minimizar el número de pantallas/clics necesarios para completar cualquier acción, creando un flujo de navegación lo más plano y directo posible.

### 8bis.3 Rachas (streaks)
- Cada hábito tiene una **racha propia**, calculada según su periodo de recurrencia (día/semana/mes): número de periodos **naturales y consecutivos ya cerrados** en los que el hábito se cumplió.
- El periodo natural en curso (aún no terminado) **no cuenta ni suma ni rompe** la racha — la racha se calcula únicamente sobre periodos pasados ya resueltos.
- La racha se representa con un **icono de fuego** (u otro icono temático elegido durante el diseño visual, manteniendo el espíritu de icono reconocible tipo Duolingo) junto al número de periodos consecutivos, visible en la tarjeta del hábito y en su página de detalle.

### 8bis.4 Momentos de recompensa
La aplicación debe implementar explícitamente estos 5 momentos de recompensa/feedback. Todas las animaciones deben construirse con **movimiento de los propios elementos de la UI** (color, forma, escala, posición) en lugar de efectos genéricos superpuestos (ej. nada de confeti). Todos los sonidos se generan **programáticamente vía Web Audio API** (osciladores + envolvente de ganancia), sin ficheros de audio externos, evitando dependencias de licencias y manteniendo la app ligera para la Raspberry Pi.

1. **Completar una tarea individual** (slider llega al final): micro-celebración inmediata y no bloqueante — el propio slider/tarjeta reacciona (cambio de color, pequeño rebote/escala) al completarse. Sonido: **pop suave y corto** (oscilador sine, barrido ~600→900 Hz, ~80 ms).
2. **Completar el periodo de un hábito** (objetivo del día/semana/mes cumplido): celebración más notable que la de una tarea individual — animación de mayor recorrido sobre la tarjeta/indicador del hábito (p. ej. cambio de color más amplio, pulso, transformación del indicador de progreso). Sonido: **chime ascendente de 2-3 notas** (arpegio, oscilador triangle).
3. **Aumentar una racha** (se cierra un periodo más consecutivo cumplido): el icono de racha (fuego) se anima creciendo/intensificándose y el contador incrementa con una transición visible. Sonido: **ding corto ascendente y brillante** (2 notas rápidas, oscilador sine).
4. **Romper una racha:** mensaje **suave, no punitivo ni culpabilizador**, coherente con "alertas bonitas y no disruptivas". Animación de desvanecimiento suave del icono de racha (nunca un efecto brusco o negativo). Sonido: **descenso suave de 2 notas**, ganancia baja, decay largo, sin disonancia (evitar intervalos que suenen "a error").
5. **Alcanzar/superar el umbral en un hábito numérico** (al confirmar el modal de registro): feedback visual inmediato en el propio modal al confirmar (p. ej. el valor introducido y el indicador de umbral reaccionan con color/animación de éxito antes de cerrarse). Sonido: **chime doble "premiado"** (2 notas con un ligero efecto de espacialidad/delay), distinto y algo más satisfactorio que el de tarea individual.

### 8bis.5 Visualización de datos ("de un vistazo")
- Las visualizaciones de progreso, métricas y estadísticas deben priorizar la **comprensión instantánea por encima del detalle numérico exhaustivo**: nada de tablas densas de números pequeños como primera capa de lectura.
- Principios obligatorios para gráficos, heatmaps, barras de afinidad y indicadores de progreso:
  - **Tamaño y jerarquía:** el dato clave (¿voy bien o mal?) debe ser lo más grande y visualmente dominante de la pantalla/tarjeta. El detalle numérico exacto puede existir, pero en un tamaño secundario o accesible con una interacción adicional (tooltip, expandir), nunca compitiendo visualmente con el indicador principal.
  - **Codificación por color, no solo por número:** el estado de cumplimiento se comunica primero por color (dentro de la paleta parametrizable del usuario: p. ej. tono "de éxito" vs. tono "de alerta/atención") y forma (barra llena vs. vacía, anillo cerrado vs. abierto), de modo que se entienda el estado sin leer ningún número.
  - **Distribución que dirige la atención:** en vistas con varios hábitos/categorías a la vez (vista "Objetivos", "Estadísticas"), los elementos que requieren atención (objetivo en riesgo, racha a punto de romperse, umbral no alcanzado) deben destacar visualmente sobre los que van bien (mayor contraste, tamaño o posición prioritaria), de forma que el usuario identifique "dónde hay que apretar" con un vistazo, sin tener que leer cada tarjeta en detalle.
  - **Transiciones suaves:** cualquier cambio de valor en un gráfico o indicador (al completar una tarea, al cambiar de periodo) se anima con una transición, nunca con un salto brusco.
- **Cuidado del detalle ("carta de presentación"):** el frontend es la principal carta de presentación de la aplicación. Los detalles visuales pequeños (esquinas redondeadas consistentes, micro-patrones como rayas diagonales para estados "fallido" en vez de un color plano, espaciados cuidados, consistencia de estilo entre componentes) deben aplicarse en **toda la aplicación**, no solo en los componentes más visibles — este nivel de cuidado es un requisito transversal, no opcional ni limitado a pantallas concretas.

---

## 9. Requisitos no funcionales

### 9.1 Filosofía del producto
Lo que pretende esta web, junto con todos sus requisitos funcionales, es que el usuario no deba pensar para poder cumplir sus objetivos. Él debe poder poner, agrupar e introducir todos sus objetivos con detalles de "qué significa éxito" (recurrencia, cuántas veces al día, agrupaciones de hábitos, ciclos...) y el sistema se encarga de distribuir, recordar y visualizar/graficar el proceso, para que el usuario vaya tomando acción sobre ello y pueda ir acercándose a su objetivo.

### 9.2 Buenas prácticas de ingeniería
- Uso de constantes en lugar de textos libres o números mágicos.
- Buen manejo de errores: la UI debe visualizar claramente qué ha ocurrido, qué ha fallado o qué input falta.
- Reutilización de componentes.

### 9.3 Logging y observabilidad
- El backend debe seguir **estándares habituales de logging estructurado** (niveles info/warn/error, mensajes con contexto suficiente para depurar: qué operación, qué hábito/entidad afectada, causa del error) para que cualquier fallo (ej. envío de email fallido, error de escritura en base de datos) sea fácil de diagnosticar revisando los logs del contenedor (`docker logs`).
- No se requiere infraestructura de observabilidad adicional (métricas, tracing, dashboards externos) dado el carácter personal/single-node del despliegue.

### 9.4 Responsive y experiencia de usuario
- La aplicación debe ser **totalmente responsive**, con especial cuidado en dos escenarios de referencia: **pantallas grandes en landscape** (portátiles/monitores) y **pantallas pequeñas en portrait** (móviles).
- En ambos escenarios se debe mantener la **experiencia de recompensa/dopamina** al completar objetivos (animaciones/transiciones del slider al completar, feedback visual satisfactorio) y la calidad de las visualizaciones (heatmaps, gráficos de línea, barras de afinidad) — ninguna de las dos debe degradarse en tamaños de pantalla pequeños.
- Debe ser minimalista, con recursos interesantes: alertas bonitas y no disruptivas, transiciones y elementos de interacción fáciles y divertidos de usar. El objetivo es reducir el trabajo del usuario para manejar sus hábitos, de manera que pueda centrarse en completar sus objetivos.
- **Accesibilidad (a11y) queda explícitamente fuera de alcance** de este proyecto (sin requisitos de contraste, navegación por teclado, ARIA, lectores de pantalla, etc.), al ser una aplicación personal de un solo usuario.

### 9.5 Testing
- Se requiere **testing de caja negra** enfocado exclusivamente en verificar los **requisitos funcionales** de este documento (crear/editar/eliminar hábitos, cálculo de cumplimiento acumulado/individual, algoritmo de auto-asignación y reasignación, afinidad al objetivo, envío de emails de recordatorio y reportes, categorías, vistas principales).
- El objetivo de estos tests es servir de **red de seguridad de regresión**: garantizar que los requisitos funcionales se mantienen cumplidos a lo largo del tiempo a medida que el código evoluciona.
- **No es objetivo** perseguir cobertura de código (coverage), ni testear exhaustivamente cada camino/rama interna o caso borde de implementación — solo el comportamiento observable descrito en los requisitos funcionales.

### 9.6 Seguridad y persistencia (resumen)
- Sin autenticación, sin multiusuario (ver Contexto).
- Endpoints de reportes sin auth propia; protección delegada a VPN de red privada (ver 4.3).
- Persistencia SQLite en volumen Docker; backups fuera de alcance (ver sección 8).
