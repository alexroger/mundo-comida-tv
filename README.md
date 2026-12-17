# Mundo Comida TV

Panel en español con cinco pantallas iniciales. La Juana tiene dos LG 65UT80006LA horizontales con webOS 25. Limoncello tiene una Xiaomi L75MB-FPEU con Fire OS 8. Inboxe y Casa DBandeira tienen una pantalla cada uno.

## Publicación desde GitHub

1. En hPanel, crea un sitio de tipo aplicación web Node.js en el subdominio independiente `gestiontv.bebyte.net`. Conserva el sitio principal. Vincula únicamente el repositorio privado del proyecto, rama `main`, raíz del repositorio.
2. Elige el entorno Node.js 24.x, tipo Express, gestor npm y entrada `app.js`. El comando `npm run build` comprueba la sintaxis. No hay un directorio estático de salida. El servidor escucha en el puerto asignado por la plataforma. Usa una instancia.
3. En las variables del servidor define `MC_PASSWORD` con una contraseña exclusiva de al menos 12 caracteres. Utiliza un gestor de contraseñas y evita guardar el valor en el repositorio. Activa HTTPS para el subdominio y redirige HTTP a HTTPS en la plataforma. Las cookies son seguras de forma predeterminada.
4. Si necesitas personalizar el directorio, define `MC_DATA` con una ruta privada, absoluta, escribible y persistente fuera de `hbuilds` y `public_html`. Por defecto, la aplicación elige `.mundo-comida-tv` junto a esas carpetas en la estructura de dominios de Hostinger. En otro entorno utiliza el directorio personal del proceso. Comprueba en el registro de inicio la ubicación elegida.
5. Inicia el despliegue. Comprueba `https://gestiontv.bebyte.net/health`, inicia sesión en la raíz y revisa las cinco pantallas. Activa el despliegue automático de la rama principal si está disponible. Antes de actualizar ejecuta `npm test` con Node 24. Tras la primera actualización comprueba que las vinculaciones y los archivos sigan disponibles.

La aplicación prepara SQLite y las tablas en el primer inicio. Las sesiones de administración y los códigos temporales se guardan en memoria. Al reiniciar el servidor hay que iniciar sesión de nuevo. Los vínculos ya establecidos se guardan en SQLite mediante huellas de las credenciales de los reproductores.

## Acceso de la oficina

El único usuario es `oficina.central`. La contraseña inicial es la variable privada `MC_PASSWORD`. Se puede cambiar en **Locales → Mi cuenta**. El servidor guarda un hash scrypt con sal aleatoria en SQLite. El cambio cierra las sesiones de administración sin desvincular las pantallas. Para recuperar el acceso, cambia la variable en Hostinger a un valor nuevo y reinicia el proceso. Mientras la variable permanezca igual, se conservará la contraseña cambiada desde el panel.

## Conectar una pantalla

1. Con el servidor publicado, abre la aplicación de TV y confirma `https://gestiontv.bebyte.net`. También puedes abrir `https://gestiontv.bebyte.net/tv` en el navegador de la TV. Pulsa OK para solicitar pantalla completa.
2. En la oficina abre **Pantallas → Vincular TV**, elige el local y la TV correcta y escribe las seis cifras que muestra. El código caduca en diez minutos. Para probar dos pantallas en el mismo ordenador usa perfiles de navegador distintos. Las pestañas de un mismo perfil comparten el vínculo.
3. Publica una imagen de prueba en una única TV y confirma físicamente el destino. Repite con las demás. El estado en línea indica que el reproductor contactó con el servidor en los últimos 35 segundos. No confirma el encendido del panel físico ni que todos los fotogramas se hayan mostrado.
4. Si cambias de aparato, desvincula el anterior en **Locales**. Los archivos ya descargados pueden permanecer en la caché local del navegador.

### LG y Android TV

- **LG webOS**. El IPK es un paquete piloto. Instala Developer Mode desde la tienda de LG, inicia sesión con una cuenta de desarrollador, activa el modo y reinicia. En la misma red, activa Key Server y configura la TV con la CLI de webOS. Obtén la clave con `ares-novacom --device lajuana1 --getkey`. Instala con `ares-install --device lajuana1 MundoComidaLG.ipk` y abre con `ares-launch --device lajuana1 es.mundocomida.pantallas`. Sustituye el alias por el que asignaste con `ares-setup-device`. Repite con la segunda TV. Si la CLI no acepta el paquete de prueba, genera el paquete oficial con `ares-package webos`. El modo de desarrollo caduca y puede eliminar la aplicación. Para operación permanente valida un método de distribución compatible o utiliza un reproductor HDMI administrado.
- **Android TV y Fire TV con Fire OS**. Instala Mundo Comida TV 2 desde Locales. El APK requiere Android 7 o posterior y WebView actualizado. El identificador nuevo es `es.mundocomida.pantallas.tv`. La primera compilación utilizó una firma temporal. La nueva se instala en paralelo. Abre la versión 2, marca el inicio automático, pulsa Conectar y usa Sustituir en la fila de la TV con el nuevo código. La lista se descargará de nuevo. El reproductor anterior puede conservar sus copias locales.
- Para cambiar el inicio automático, pulsa Atrás en la versión 2. La opción Ver permiso abre los ajustes de superposición si existen. La aplicación no muestra ventanas superpuestas. El sistema decide si permite iniciar la actividad al terminar el arranque. Al salir del modo de espera el receptor de pantalla requiere que la aplicación siga en memoria. Prueba en cada modelo un reinicio completo y una salida del modo de espera con el mando. El botón de encendido y el volumen físico siguen en el mando del televisor.
- **LG y Samsung**. El reproductor comprueba la programación al volver al primer plano. En LG doméstico el arranque en frío de aplicaciones de terceros no está disponible. Si se admite, usa Acceso rápido. En Samsung comprueba Ejecución de la última aplicación. Los paquetes instalados con Tizen Studio son para pruebas y pueden desaparecer al apagar o desconectar. Si se requiere un inicio sin intervención, valida un reproductor HDMI administrado y la entrada al encender.

## Preparar una emisión

1. Abre **Biblioteca** y sube imágenes JPG, PNG o WebP y vídeos MP4. También puedes crear un cartel con el nombre del local, texto y precio. La aplicación admite hasta 200 MB por archivo. El proveedor puede aplicar límites menores. Para la prueba inicial utiliza vídeos breves H.264, 1080p, sin sonido.
2. En **Nueva emisión**, selecciona columnas o filas. Elige pantalla completa, mitades, un tercio y dos tercios, dos tercios y un tercio o tres zonas iguales. Para una TV montada de lado configura el giro en **Locales**.
3. Selecciona la zona en la vista previa y añade archivos en orden. Prueba una imagen de 5 segundos, un vídeo completo, otra imagen de 8 segundos y otro vídeo. Cambia las posiciones con las flechas. Activa **Repetir** para reiniciar al terminar. Si desactivas esta opción queda visible la última imagen o el último fotograma del vídeo. El fundido dura 0,6 segundos. Cada zona avanza por separado.
4. En otra zona añade una sola imagen para que permanezca fija. **Mostrar todo** conserva la imagen completa. **Rellenar y recortar** cubre la zona. Pulsa **Probar secuencia** antes de publicar.
5. En **Elegir pantallas**, marca una TV, un local o toda la red. Puedes cambiar la secuencia habitual o programar un intervalo. El editor usa la zona horaria del navegador de la oficina. Al concluir la programación vuelve la secuencia habitual. Los reproductores consultan los cambios cada pocos segundos.

Cada TV necesita conexión para vincularse y descargar la emisión activa. Abre de nuevo /tv tras actualizar el software del reproductor. En Pantallas y en Mando comprueba que aparezca **Guardado en la TV**. La lista se reproduce desde el almacenamiento local del navegador (Cache Storage) y solo se descargan los archivos que faltan. La copia anterior sigue disponible durante la actualización. Si se interrumpe una transferencia, se vuelve a intentar. Cuando se guarda la nueva lista, se eliminan los archivos que ya no utiliza. Al desvincular la TV, el reproductor borra los medios cuando vuelve a contactar con el servidor.

Sin conexión se mantiene la última lista completa, con sus ajustes de repetición. El arranque sin red requiere que el navegador admita Service Worker y conserve la página y los medios. Los cambios de horario y el mando necesitan conexión. El servidor sigue recibiendo el estado y, si el panel está abierto, capturas periódicas. No borres los datos del navegador ni uses navegación privada. Si falta espacio o el dispositivo no admite almacenamiento local, el panel indica **En línea** y los archivos dependen de la red. Antes de usar una TV en producción, comprueba dos vueltas completas, corta la red y vuelve a abrir el reproductor.

 La reproducción simultánea de varios vídeos depende de los decodificadores del equipo. Verifica primero un vídeo junto a una imagen fija. El panel inicia las pantallas sin emisiones para evitar mostrar ejemplos por accidente.

## Datos y copias

El directorio privado contiene `mundo.sqlite`, los medios y sus archivos de tipo. Para una copia manual en un entorno con Node 24, evita editar durante la copia y ejecuta `node backup.mjs` con el mismo `MC_DATA`. El script crea una carpeta hermana con una instantánea SQLite y los medios asociados, y comprueba la integridad. En alojamiento administrado también puedes usar la copia de seguridad de la cuenta si incluye el directorio privado. Conserva una copia independiente protegida. Para restaurar, detén la instancia, conserva la carpeta anterior, restaura la copia completa en una carpeta vacía y vuelve a iniciar con esa ruta.

## Prueba local

Usa Node 24. Ejecuta `npm install` y `npm test`. Para una sesión local privada en macOS, usa `bash iniciar-mac.sh` y visita `http://127.0.0.1:8787`. Las aplicaciones de TV requieren un servidor HTTPS. La demostración HTML independiente almacena datos en su propio navegador y no sincroniza con el servidor.

## Referencias

- [Hostinger · Aplicaciones Node.js](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)
- [LG · Developer Mode](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
- [LG · CLI](https://webostv.developer.lge.com/develop/tools/cli-dev-guide)
- [Android TV](https://developer.android.com/training/tv/get-started/create)


## Mando y monitorización

Cada pantalla vinculada dispone de **Mando** para pausar, reanudar, reiniciar la secuencia, silenciar y ajustar el volumen de los vídeos. El audio empieza silenciado. En algunos navegadores se necesita pulsar OK en el televisor para oírlo. Los ajustes se conservan en SQLite.

Mientras la oficina consulta las pantallas, el reproductor envía una captura reducida de sus imágenes y vídeos cada pocos segundos. Se conserva en memoria la más reciente y deja de mostrarse cuando caduca. No se utiliza la cámara, el micrófono ni la captura de otras entradas. La tarjeta indica «Contenido previsto» hasta recibir una imagen. Comprueba la hora de la captura y la confirmación de los ajustes. El estado de la conexión del reproductor no confirma que la pantalla física esté encendida.

## Reloj y temperatura

En **Locales → Configurar** elige la esquina de cada widget o déjalo desactivado. Puedes combinar los modelos Clásico, Cápsula, Tarjeta y Analógico o Circular con cuatro tamaños independientes, desde Pequeño hasta Extra grande. Comprueba la vista previa y pulsa **Guardar**. Si coinciden, se apilan. Puedes ajustar la opacidad del fondo entre el 15 y el 90 %. El reloj utiliza Europe/Madrid. La temperatura es una estimación horaria redondeada para Málaga, no una medición en el local. Datos de [MET Norway](https://api.met.no/weatherapi/locationforecast/2.0/documentation), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El servidor comparte una caché entre pantallas y, si falta información reciente, el widget se oculta.

## Almacenamiento por TV

En **Pantallas → Almacenamiento** o en **Mando → Almacenamiento** puedes consultar la última lectura de los medios locales del reproductor. Reabre /tv una vez en cada dispositivo tras instalar esta actualización. El reproductor informa al cambiar la lista, aproximadamente cada minuto y al solicitar una actualización. La suma corresponde solo a los archivos multimedia de Mundo Comida TV. Cada fila muestra el nombre, el tipo, el tamaño y el momento del envío de esa copia en hora de Málaga. Los archivos antiguos sin marca de tiempo aparecen como «Sin fecha».

- **Borrar copia** o **Borrar sin uso** elimina únicamente copias locales sin uso.
- **Retirar de esta TV** quita todas las apariciones del archivo de la lista habitual de esa pantalla y solicita la limpieza local. Si es el último contenido de una pantalla completa, el reproductor quedará en espera. Si deja una zona vacía, sustituye el archivo en el editor. Los archivos programados y la última copia de respaldo se protegen.
- Si la TV no tiene conexión, la solicitud queda pendiente en SQLite. El panel muestra el resultado cuando el reproductor informa de nuevo. Los originales de la biblioteca y las listas de las demás TV se conservan.

## Locales y aplicaciones

En Locales, crea el establecimiento, añade una TV y selecciona su orientación. Pulsa «Editar TV» para cambiarla de local o modificar los widgets. «Sustituir» verifica el nuevo código antes de retirar el vínculo anterior. Conserva emisiones y ajustes de imagen y reinicia el mando. Las altas y bajas se guardan en SQLite sin restaurar los locales iniciales al reiniciar. Para eliminar un local primero hay que trasladar o eliminar sus pantallas.

«Guía y vídeo» ofrece instrucciones para Fire OS, Android TV, LG webOS y Samsung Tizen. Los paquetes de prueba de downloads requieren una sesión de oficina. Para LG, ejecuta `python3 make-ipk.py` y copia el IPK a downloads. Genera el widget sin firmar con `python3 make-wgt.py`. Para probarlo en el televisor, firma en Tizen Studio con el certificado Samsung del dispositivo de destino. No guardes certificados ni claves privadas en Git. La URL del reproductor para navegadores compatibles es https://gestiontv.bebyte.net/tv.

## Actualización del reproductor

La aplicación sirve el reproductor común desde `/tv`. Tras este primer despliegue, vuelve a abrir las sesiones antiguas una vez. Al cambiar la página del reproductor o el service worker cambia la huella de versión. Las TV vinculadas la comparan en cada consulta. Tras dos confirmaciones con la página visible y sin descargas o informes pendientes, comprueban la respuesta completa y vuelven a cargar la página. Si hay un service worker activo, se conserva una copia local de la página pública. La caché de medios permanece separada. Si falla la comprobación, el contenido continúa y se reintenta al cabo de un minuto.

En Locales, la versión y el estado de inicio proceden del reproductor conectado. El ajuste de inicio automático no certifica que el fabricante lo permita. «Actualizar ahora» pide una recarga de la sesión actual. La orden no se vuelve a ejecutar en la sesión siguiente. La recarga reinicia la secuencia y el navegador puede pedir que se reactive la pantalla completa. Una TV cerrada o apagada tendrá que abrir el reproductor para recibir cambios.

Los permisos y el código nativo siguen dependiendo del instalador de cada plataforma. Para un nuevo APK incrementa versionCode, actualiza versionName y el indicador MundoTV del agente de usuario. Ejecuta `bash android/build.sh` con JDK 17, Android SDK 36, `KS_PATH` y `KS_PASS_FILE` apuntando al almacén de firma protegido y al fichero de contraseña, fuera del repositorio. El script comprueba la huella pública de `android/certificate.sha256` antes de publicar el APK en downloads. Conserva una copia privada y segura de la firma. No se incluye en el despliegue.

### Biblioteca y reproducción

Pulsa la miniatura para ver la imagen o reproducir el vídeo original con los controles del navegador. «Descargar» guarda el archivo sin convertirlo. Ambas acciones dejan intacta la programación. La descarga de originales está reservada a la sesión de oficina.

Cada zona con un único vídeo en bucle reutiliza el reproductor. Entre vídeos consecutivos se conserva una imagen fija durante el cambio cuando el dispositivo permite capturarla. En equipos con Web Crypto y Blob.arrayBuffer se comprueban los vídeos en bloques de 2 MiB al preparar la lista y al leer la copia local. Una copia que no coincide se vuelve a solicitar con conexión. La comprobación de bytes no detecta problemas del códec ni errores visuales del decodificador.

El mando indica las dimensiones del vídeo y, si el navegador facilita el dato, los fotogramas perdidos. Para investigar una imagen dañada, anota el archivo, el segundo del fallo y si ocurre también al reproducir el original descargado.

### LG: aviso de conexión de un dispositivo móvil

La autorización del sistema LG y el vínculo de seis cifras de Mundo Comida son independientes. El reproductor consulta al servidor por HTTPS y no abre conexiones SSAP a la TV. El IPK abre la URL del reproductor y no registra mandos móviles. Si la emisión continúa detrás del aviso de LG, investiga primero el ordenador, controlador o automatización externa que intenta conectarse a la TV.

1. Deja ambas emisiones abiertas y pausa temporalmente solo la automatización que lanza la app. Observa si los avisos desaparecen durante dos minutos. No apruebes dispositivos desconocidos.
2. Si se confirma el origen, conserva las credenciales de autorización por TV en esa herramienta y evita las solicitudes de registro repetitivas. Ejecuta el lanzamiento solo cuando sea necesario. Un equipo con la CLI oficial de LG y la TV configurada previamente en Developer Mode puede consultar `ares-launch --device ALIAS --running` y abrir el paquete instalado mediante `ares-launch --device ALIAS es.mundocomida.pantallas`. Sustituye ALIAS por el nombre configurado. No requiere volver a instalar el IPK.
3. Comprueba el encendido desde espera, el arranque tras apagar y volver a encender, y dos minutos de reproducción sin avisos en ambas TV. Si siguen apareciendo, identifica el origen de las conexiones en la red local.

Referencia: https://webostv.developer.lge.com/develop/tools/webos-tv-cli-dev-guide
