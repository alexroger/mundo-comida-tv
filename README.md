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
- **Android TV y Fire TV con Fire OS**. Comprueba que admite APK. El APK requiere Android 7 o posterior, WebView actualizado y un certificado HTTPS válido. Instala el paquete de prueba solo en un dispositivo Android compatible. Pulsa Atrás para cambiar el servidor. La compilación de prueba utiliza una clave temporal. Para actualizaciones de producción, utiliza una clave de firma propia y estable. El script `android/build.sh` admite `KS_PATH` y `KS_PASS` para un almacén existente, JDK 17 y SDK Android 36.
- Comprueba en cada modelo el inicio tras apagar y volver a encender. El piloto no arranca automáticamente con la TV. El apagado y el volumen físico quedan en el mando del televisor.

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

«Guía y vídeo» ofrece instrucciones para Fire OS, Android TV, LG webOS y Samsung Tizen. Los paquetes de prueba de downloads requieren una sesión de oficina. Al crear nuevas versiones, copia el APK y el IPK a downloads después de compilarlos. Genera el widget sin firmar con `python3 make-wgt.py`. Para probarlo en el televisor, firma en Tizen Studio con el certificado Samsung del dispositivo de destino. No guardes certificados ni claves privadas en Git. La URL del reproductor para navegadores compatibles es https://gestiontv.bebyte.net/tv.
